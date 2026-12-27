import http from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { key, digest, openDB, atomic } from "./db.mjs";
import { channels, enqueue, tick, deliver } from "./notify.mjs";
const demo = process.argv.includes("--demo"),
  port = Number(process.env.PORT || (demo ? 4188 : 4189));
const origin = demo ? "http://127.0.0.1:" + port : process.env.ORIGIN;
if (
  !origin ||
  new URL(origin).origin !== origin ||
  (!origin.startsWith("https://") && origin !== "http://127.0.0.1:" + port)
)
  throw Error("请配置 ORIGIN，使用 HTTPS 站点根地址，末尾不带斜杠");
const db = openDB(demo);
const get = (sql, ...args) => db.prepare(sql).get(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
if (!get("select id from users where id=2"))
  throw Error("请先执行 pnpm accounts");
const files = new Map();
for (const name of readdirSync("dist", { recursive: true })) {
  const type = {
    html: "text/html; charset=utf-8",
    css: "text/css",
    js: "text/javascript",
    webp: "image/webp",
    svg: "image/svg+xml",
    woff2: "font/woff2",
    png: "image/png",
  }[name.split(".").pop()];
  if (typeof type === "string")
    files.set("/" + name.replaceAll("\\", "/"), [
      type,
      readFileSync("dist/" + name),
    ]);
}
const cookie = demo
  ? "ep_demo"
  : origin.startsWith("https:")
    ? "__Host-ep"
    : "ep_local";
let failed = [],
  testAt = {};
function check(ok, msg = "请检查输入内容", status = 400) {
  if (!ok) throw Object.assign(Error(msg), { status });
}
function str(v, n, required = false) {
  check(typeof v === "string" && v.length <= n && (!required || v.trim()));
  return v.trim();
}
const server = http.createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
  );
  const json = (obj, status = 200) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(obj));
  };
  try {
    const path = req.url.split("?")[0];
    if (!path.startsWith("/api/")) {
      const file = files.get(path === "/" ? "/index.html" : path);
      check(file, "页面不存在", 404);
      res.writeHead(200, {
        "Content-Type": file[0],
        "Cache-Control": path.startsWith("/assets/")
          ? "public,max-age=31536000,immutable"
          : "no-cache",
      });
      return res.end(file[1]);
    }
    let p = {};
    const post = req.method === "POST";
    check(
      post || (req.method === "GET" && path === "/api/state"),
      "请求方式不正确",
      405,
    );
    if (post) {
      check(
        req.headers.origin === origin &&
          req.headers["content-type"] === "application/json",
        "来源不匹配",
        403,
      );
      let chunks = [],
        size = 0;
      for await (const c of req) {
        size += c.length;
        check(size < 300000);
        chunks.push(c);
      }
      try {
        p = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        check(false);
      }
      check(p && typeof p === "object");
    }
    const token =
      (req.headers.cookie || "")
        .split(/; */)
        .find((x) => x.startsWith(cookie + "="))
        ?.split("=")[1] || "";
    const session = digest(token);
    const set = (t, max) =>
      res.setHeader(
        "Set-Cookie",
        cookie +
          "=" +
          t +
          "; Path=/; SameSite=Lax; HttpOnly; Max-Age=" +
          max +
          (origin.startsWith("https:") ? "; Secure" : ""),
      );
    if (path === "/api/login") {
      failed = failed.filter((t) => t > Date.now() - 60000);
      check(failed.length < 15, "请稍后再试", 429);
      const user = demo
        ? [1, 2].includes(p.uid) && { id: p.uid }
        : get(
            "select id from users where secret=?",
            digest(str(p.secret, 100, true)),
          );
      if (!user) {
        failed.push(Date.now());
        check(false, "登录密钥无效", 403);
      }
      const t = key();
      run(
        "delete from sessions where token=? or expires<=?",
        session,
        Date.now(),
      );
      run(
        "insert into sessions values(?,?,?)",
        digest(t),
        user.id,
        Date.now() + 30 * 86400000,
      );
      set(t, 2592000);
      return json({});
    }
    const uid = get(
      "select uid from sessions where token=? and expires>?",
      session,
      Date.now(),
    )?.uid;
    if (!uid && path === "/api/state") return json({ demo });
    check(uid, "请重新登录", 401);
    if (post && p.actor !== undefined)
      check(p.actor === uid, "账户已切换，请刷新后再试", 409);
    const u = get("select id,name,notify,receipts from users where id=?", uid);
    const other = 3 - uid;
    const available = demo ? ["off"] : channels(uid);
    if (path === "/api/state") {
      const letters = db
        .prepare(
          "select l.*, case when author=? then null else l.opened end as seen,m.star,m.alarm from letters l left join marks m on l.id=m.lid and m.uid=? order by created desc,l.rowid desc",
        )
        .all(uid, uid);
      for (const l of letters) delete l.opened;
      return json({
        demo,
        user: u,
        partner: get("select name from users where id=?", other).name,
        letters,
        channels: available,
        failed: get(
          "select count(*) n from jobs where uid=? and attempts>=5",
          uid,
        ).n,
      });
    }
    if (path === "/api/logout") {
      run(
        p.all
          ? "delete from sessions where uid=?"
          : "delete from sessions where token=?",
        p.all ? uid : session,
      );
      set("", 0);
    } else if (path === "/api/settings") {
      check(available.includes(p.notify));
      run(
        "update users set name=?,notify=?,receipts=? where id=?",
        str(p.name, 24, true),
        p.notify,
        +!!p.receipts,
        uid,
      );
      if (p.notify === "off") run("delete from jobs where uid=?", uid);
    } else if (path === "/api/test") {
      check(u.notify !== "off" && available.includes(u.notify));
      check(!(testAt[uid] > Date.now() - 60000), "一分钟内只能试投一次");
      testAt[uid] = Date.now();
      try {
        await deliver(u.notify, uid, "test");
      } catch {
        check(false, "渠道未受理，请检查配置", 502);
      }
    } else if (path === "/api/retry") {
      run(
        "update jobs set attempts=0,due=? where uid=? and attempts>=5",
        Date.now(),
        uid,
      );
    } else {
      const id = str(p.id, 64, true);
      const l = get("select * from letters where id=?", id);
      atomic(db, () => {
        if (path === "/api/send") {
          check(/^[a-f0-9-]{36}$/.test(id) && [0, 1, 2, 3].includes(p.stamp));
          const title = str(p.title, 100) || "无题",
            body = str(p.body, 50000, true),
            pen = str(p.pen, 24) || u.name,
            parent = str(p.parent, 64);
          if (l) {
            check(
              l.author === uid &&
                l.title === title &&
                l.body === body &&
                l.pen === pen &&
                l.parent === parent &&
                l.stamp === p.stamp,
              "已寄出的信与本次内容不同，请另起一封",
              409,
            );
            return;
          }
          check(!parent || get("select id from letters where id=?", parent));
          run(
            "insert into letters values(?,?,?,?,?,?,?,?,?,?)",
            id,
            uid,
            title,
            body,
            pen,
            p.stamp,
            parent,
            Date.now(),
            "",
            0,
          );
          enqueue(db, other, "letter");
          return;
        }
        check(l, "信件不存在", 404);
        if (path === "/api/open" || path === "/api/receipt") {
          check(l.author !== uid, "只能对来信操作", 403);
          run("update letters set opened=1 where id=?", id);
          if (path === "/api/receipt" && !l.receipt) {
            run(
              "update letters set receipt=? where id=?",
              str(p.text, 40, true),
              id,
            );
            enqueue(db, other, "receipt");
          }
        } else if (path === "/api/mark") {
          run("insert or ignore into marks(uid,lid) values(?,?)", uid, id);
          if (typeof p.star === "boolean")
            run(
              "update marks set star=? where uid=? and lid=?",
              +p.star,
              uid,
              id,
            );
          if (p.alarm !== undefined) {
            check(
              p.alarm === 0 ||
                (Number.isSafeInteger(p.alarm) &&
                  p.alarm > Date.now() &&
                  p.alarm < 8640000000000000),
              "请选择未来的时间",
            );
            run(
              "update marks set alarm=? where uid=? and lid=?",
              p.alarm,
              uid,
              id,
            );
          }
        } else check(false, "未知请求", 404);
      });
    }
    json({});
  } catch (err) {
    const status = Number.isInteger(err.status) ? err.status : 500;
    json({ error: status === 500 ? "服务暂时不可用" : err.message }, status);
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log("Epistola", demo ? "DEMO" : "PRIVATE", origin),
);
if (!demo) {
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await tick(db);
    } catch {
      console.error("通知调度异常");
    } finally {
      busy = false;
    }
  }, 10000);
}
