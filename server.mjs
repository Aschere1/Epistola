import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
let pending = 0;
const dummySalt = key();
async function hashPassword(pass, salt) {
  check(typeof pass === "string" && pass.length <= 256, "密码格式不正确");
  check(pending < 2, "登录繁忙，请稍后再试", 429);
  pending++;
  try {
    return await derive(pass, salt, 32, {
      N: 131072,
      r: 8,
      p: 1,
      maxmem: 160 * 1024 * 1024,
    });
  } finally {
    pending--;
  }
}
function newPassword(value) {
  check(
    typeof value === "string" &&
      [...value].length >= 8 &&
      value.length <= 256 &&
      !!value.trim(),
    "密码至少需要 8 个字符",
  );
  return value;
}
function throttle() {
  failed = failed.filter((t) => t > Date.now() - 60000);
  check(failed.length < 15, "请稍后再试", 429);
}
function verify(ok) {
  if (!ok) {
    failed.push(Date.now());
    check(false, "账号、密码或邀请码不正确", 403);
  }
}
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
          "; Path=/; SameSite=Lax; HttpOnly" +
          (max === null ? "" : "; Max-Age=" + max) +
          (origin.startsWith("https:") ? "; Secure" : ""),
      );

    if (path === "/api/login" || path === "/api/claim") {
      throttle();
      let account;
      if (demo) {
        verify(path === "/api/login" && [1, 2].includes(p.uid));
        account = p.uid;
      } else {
        const login = str(p.login ?? "", 80)
          .normalize("NFKC")
          .toLowerCase();
        if (path === "/api/claim") {
          const invite = digest(str(p.secret, 100, true));
          const row = get("select id from users where secret=?", invite);
          verify(row);
          check(
            /^[\p{L}\p{N}_.@+\-]{2,80}$/u.test(login),
            "账号请用 2 至 80 个字母、汉字、数字或邮箱常用符号",
          );
          const salt = key(),
            verifier = (
              await hashPassword(newPassword(p.password), salt)
            ).toString("hex");
          account = row.id;
          atomic(db, () => {
            check(
              !get("select uid from passwords where login=?", login),
              "账号已使用，请换一个",
              409,
            );
            verify(
              run(
                "update users set secret=null where id=? and secret=?",
                account,
                invite,
              ).changes === 1,
            );
            run(
              "insert into passwords values(?,?,?,?)",
              account,
              login,
              salt,
              verifier,
            );
            run("delete from sessions where uid=?", account);
          });
        } else {
          verify(!!login && typeof p.password === "string");
          const row = get("select * from passwords where login=?", login);
          const hash = await hashPassword(p.password, row?.salt || dummySalt);
          verify(
            row &&
              timingSafeEqual(hash, Buffer.from(row.verifier, "hex")) &&
              get(
                "select uid from passwords where uid=? and verifier=?",
                row.uid,
                row.verifier,
              ),
          );
          account = row.uid;
        }
      }
      const t = key(),
        seconds = p.remember === true ? 90 * 86400 : 12 * 3600;
      run(
        "delete from sessions where token=? or expires<=?",
        session,
        Date.now(),
      );
      run(
        "insert into sessions values(?,?,?)",
        digest(t),
        account,
        Date.now() + seconds * 1000,
      );
      set(t, p.remember === true ? seconds : null);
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
    const u = get(
      "select id,name,notify,receipts,(select login from passwords where uid=users.id) as login from users where id=?",
      uid,
    );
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
        notices: db
          .prepare(
            "select seq,lid,kind,created from notices where uid=? order by seq desc",
          )
          .all(uid),
        failed: get(
          "select count(*) n from jobs where uid=? and attempts>=5",
          uid,
        ).n,
      });
    }
    if (path === "/api/dismiss") {
      check(Number.isSafeInteger(p.through));
      if (p.lid)
        run(
          "delete from notices where uid=? and lid=? and seq<=?",
          uid,
          str(p.lid, 64, true),
          p.through,
        );
      else run("delete from notices where uid=? and seq<=?", uid, p.through);
    } else if (path === "/api/password") {
      throttle();
      const row = get("select * from passwords where uid=?", uid);
      check(!demo && row, "请先绑定账号", 403);
      verify(
        timingSafeEqual(
          await hashPassword(p.current, row.salt),
          Buffer.from(row.verifier, "hex"),
        ),
      );
      const salt = key(),
        verifier = (await hashPassword(newPassword(p.password), salt)).toString(
          "hex",
        );
      atomic(db, () => {
        verify(
          get(
            "select uid from sessions where token=? and uid=? and expires>?",
            session,
            uid,
            Date.now(),
          ),
        );
        verify(
          run(
            "update passwords set salt=?, verifier=? where uid=? and verifier=?",
            salt,
            verifier,
            uid,
            row.verifier,
          ).changes === 1,
        );
        run("delete from sessions where uid=?", uid);
      });
      set("", 0);
    } else if (path === "/api/logout") {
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
          enqueue(db, other, "letter", id);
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
            enqueue(db, other, "receipt", id);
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
            run(
              "delete from notices where uid=? and lid=? and kind='bookmark'",
              uid,
              id,
            );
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
{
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
