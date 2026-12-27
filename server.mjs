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
    mp3: "audio/mpeg",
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
const presence = new Map();
const csrf = key();
db.exec(`create table if not exists drafts(uid integer,id text,revision integer not null,body text,primary key(uid,id));
create table if not exists lettering(lid text primary key,face text,ruled integer);
create table if not exists recent(uid integer primary key,reading text,listening text,thinking text,weather text);
create table if not exists profiles(uid integer primary key, avatar text, signature text, bio text, mood text, share integer);
create table if not exists stationery(lid text primary key, paper text, music text);`);
function profile(id) {
  const row = get(
    "select avatar,signature,bio,mood,share from profiles where uid=?",
    id,
  ) ?? { avatar: "", signature: "", bio: "", mood: "", share: 0 };
  return {
    ...row,
    ...(get(
      "select reading,listening,thinking,weather from recent where uid=?",
      id,
    ) ?? {}),
    online: row.share ? Date.now() - (presence.get(id) || 0) < 100000 : null,
  };
}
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
    if (origin.startsWith("https://")) {
      if (
        req.headers["x-forwarded-proto"] === "http" ||
        /"scheme"\s*:\s*"http"/.test(req.headers["cf-visitor"] || "")
      ) {
        if (req.method !== "GET" && req.method !== "HEAD")
          return json({ error: "请用 HTTPS 重新打开网站" }, 403);
        res.writeHead(308, { Location: origin + req.url });
        return res.end();
      }
      res.setHeader("Strict-Transport-Security", "max-age=2592000");
    }
    const path = req.url.split("?")[0];
    if (!path.startsWith("/api/")) {
      const file = files.get(path === "/" ? "/index.html" : path);
      check(file, "页面不存在", 404);
      res.writeHead(200, {
        "Content-Type": file[0],
        "Cache-Control":
          path.startsWith("/assets/") || path.startsWith("/post-v1/")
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
        (req.headers.origin === origin ||
          ((!req.headers.origin || req.headers.origin === "null") &&
            req.headers["x-epistola-request"] === csrf)) &&
          req.headers["sec-fetch-site"] !== "cross-site",
        "请从正式 HTTPS 网址重新打开，或关闭浏览器的网页转码后再试",
        403,
      );
      check(
        req.headers["content-type"]?.split(";")[0].trim().toLowerCase() ===
          "application/json",
        "请刷新页面后重试",
        415,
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
    if (!uid && path === "/api/state") return json({ demo, csrf });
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
      if (req.headers["x-epistola-visible"] === "1" && profile(uid).share)
        presence.set(uid, Date.now());
      const letters = db
        .prepare(
          "select l.*,s.paper,s.music,t.face,t.ruled,case when author=? then (l.opened=2 or l.receipt!='') else (l.opened>0) end as seen,m.star,m.alarm from letters l left join marks m on l.id=m.lid and m.uid=? left join stationery s on s.lid=l.id left join lettering t on t.lid=l.id order by created desc,l.rowid desc",
        )
        .all(uid, uid);
      for (const l of letters) delete l.opened;
      return json({
        demo,
        csrf,
        user: u,
        drafts: db
          .prepare("select id,revision,body from drafts where uid=?")
          .all(uid)
          .map((row) => ({
            id: row.id,
            revision: row.revision,
            value: row.body ? JSON.parse(row.body) : null,
          })),
        profile: profile(uid),
        friend: profile(other),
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
    if (path === "/api/draft") {
      const id = str(p.id, 36, true);
      check(
        /^[a-f0-9-]{36}$/.test(id) &&
          Number.isSafeInteger(p.revision) &&
          p.revision >= 0,
      );
      const old = get(
        "select revision,body from drafts where uid=? and id=?",
        uid,
        id,
      );
      const body = p.value === null ? null : JSON.stringify(p.value);
      if (body !== null) {
        const d = p.value;
        check(
          d &&
            d.id === id &&
            typeof d.title === "string" &&
            typeof d.body === "string" &&
            typeof d.pen === "string" &&
            Number.isSafeInteger(d.created) &&
            [0, 1, 2, 3].includes(d.stamp),
        );
        check(
          !get("select id from letters where id=?", id),
          "已寄出，请另存草稿",
          409,
        );
      }
      if (old && old.body === body) return json({ revision: old.revision });
      check(
        (old?.revision ?? 0) === p.revision && old?.body !== null,
        "草稿版本冲突",
        409,
      );
      run(
        "insert or replace into drafts values(?,?,?,?)",
        uid,
        id,
        p.revision + 1,
        body,
      );
      return json({ revision: p.revision + 1 });
    } else if (path === "/api/profile") {
      const avatar = str(p.avatar, 95000);
      check(
        !avatar ||
          /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(avatar),
        "请选择有效图片",
      );
      atomic(db, () => {
        if (p.reading !== undefined)
          run(
            "insert or replace into recent values(?,?,?,?,?)",
            uid,
            ...["reading", "listening", "thinking", "weather"].map((k) =>
              str(p[k] ?? "", 96),
            ),
          );
        run(
          "insert or replace into profiles values(?,?,?,?,?,?)",
          uid,
          avatar,
          str(p.signature, 64),
          str(p.bio, 260),
          str(p.mood, 45),
          +!!p.share,
        );
      });
      if (!p.share) presence.delete(uid);
    } else if (path === "/api/dismiss") {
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
      presence.delete(uid);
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
          const face = p.face ?? "song",
            ruled = p.ruled ?? (p.paper === "blank" ? 0 : 1);
          check(
            ["song", "brush", "pen"].includes(face) && [0, 1].includes(ruled),
          );
          const paper = p.paper ?? "classic",
            music = p.music ?? "";
          check(
            [
              "classic",
              "lake",
              "rose",
              "night",
              "honey",
              "blank",
              "olea",
              "camellia",
              "marina",
              "nocturne",
              "wisteria",
              "alpine",
            ].includes(paper) &&
              ["", "shore", "meadow", "stroll", "porch"].includes(music),
          );
          check(/^[a-f0-9-]{36}$/.test(id) && [0, 1, 2, 3].includes(p.stamp));
          const title = str(p.title, 100) || "无题",
            body = str(p.body, 50000, true),
            pen = str(p.pen, 24) || u.name,
            parent = str(p.parent, 64);
          if (l) {
            const type = get(
              "select face,ruled from lettering where lid=?",
              id,
            );
            check(
              !type || (type.face === face && type.ruled === ruled),
              "寄出的字体或横线已不同，请另起一封",
              409,
            );
            const prev = get("select * from stationery where lid=?", id);
            check(
              (prev?.paper ?? "classic") === paper &&
                (prev?.music ?? "") === music,
              "寄出的信笺或音乐已不同，请另起一封",
              409,
            );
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
          const cloud = get(
            "select revision,body from drafts where uid=? and id=?",
            uid,
            id,
          );
          if (cloud) {
            check(
              cloud.body !== null && p.revision === cloud.revision,
              "草稿有新版本，请回草稿页同步后再寄",
              409,
            );
            run(
              "update drafts set body=null,revision=revision+1 where uid=? and id=?",
              uid,
              id,
            );
          }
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
          run("insert into stationery values(?,?,?)", id, paper, music);
          run("insert into lettering values(?,?,?)", id, face, ruled);
          enqueue(db, other, "letter", id);
          return;
        }
        check(l, "信件不存在", 404);
        if (path === "/api/open" || path === "/api/receipt") {
          check(l.author !== uid, "只能对来信操作", 403);
          // Older rows with opened=1 were private. Only new visits disclose an open.
          run("update letters set opened=2 where id=? and opened<>2", id);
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
