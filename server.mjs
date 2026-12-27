import { scrypt, timingSafeEqual, randomUUID } from "node:crypto";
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
import {
  channels,
  enqueue,
  tick,
  deliver,
  releaseScheduled,
} from "./notify.mjs";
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
    webmanifest: "application/manifest+json; charset=utf-8",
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
db.exec(`create table if not exists samples(uid integer,id text primary key,title text,body text,created integer,seen integer default 0,receipt text default '');
create table if not exists photos(id text primary key,lid text not null,idx integer not null,mime text not null,data blob not null,caption text default '');
create index if not exists photos_lid on photos(lid,idx);
create table if not exists seals(lid text primary key,wax text not null);
create table if not exists schedules(lid text primary key,deliver_at integer not null,delivered integer not null default 0);
create index if not exists schedules_due on schedules(delivered,deliver_at);
create table if not exists excerpts(id text primary key,uid integer not null,lid text not null,quote text not null,note text default '',created integer not null);
create index if not exists excerpts_uid on excerpts(uid,created desc);
create table if not exists drafts(uid integer,id text,revision integer not null,body text,primary key(uid,id));
create table if not exists lettering(lid text primary key,face text,ruled integer);
create table if not exists recent(uid integer primary key,reading text,listening text,thinking text,weather text);
create table if not exists profiles(uid integer primary key, avatar text, signature text, bio text, mood text, share integer);
create table if not exists stationery(lid text primary key, paper text, music text);`);
try {
  db.exec("alter table samples add column receipt text default ''");
} catch {}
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
function parsePhoto(item) {
  check(item && typeof item === "object", "插图格式不正确");
  const raw = str(item.data, 360000, true);
  const m = /^data:(image\/(?:jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
  check(m, "仅支持 JPG 或 WebP 插图");
  const buf = Buffer.from(m[2], "base64");
  check(buf.length >= 16 && buf.length <= 240000, "单张插图过大，请压缩后再试");
  const isJpeg =
    m[1] === "image/jpeg" &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff;
  const isWebp =
    m[1] === "image/webp" &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";
  check(isJpeg || isWebp, "请选择有效的图片文件");
  return {
    mime: m[1],
    data: buf,
    caption: str(item.caption ?? "", 60),
  };
}
const INLINE_BODY_LIMIT = 15;
const ALLOWED_WAX = [
  "",
  "fleur",
  "olive",
  "camellia",
  "moon",
  "snow",
  "compass",
];
const ALLOWED_MUSIC = [
  "",
  "shore",
  "meadow",
  "stroll",
  "porch",
  "rain",
  "snow",
];
function canAccessLetter(lid, uid) {
  if (lid.startsWith("sample-"))
    return !!get("select id from samples where id=? and uid=?", lid, uid);
  const row = get(
    "select l.author, coalesce(sc.delivered, 1) as delivered from letters l left join schedules sc on sc.lid=l.id where l.id=?",
    lid,
  );
  return !!row && (row.author === uid || row.delivered === 1);
}
function loadPhotoMap() {
  const photoMap = new Map();
  for (const row of db
    .prepare("select id,lid,caption from photos order by idx asc")
    .all()) {
    if (!photoMap.has(row.lid)) photoMap.set(row.lid, []);
    photoMap.get(row.lid).push({ id: row.id, caption: row.caption || "" });
  }
  return photoMap;
}
function buildLetters(uid, { includeSamples = false, inlineLimit = 0 } = {}) {
  const photoMap = loadPhotoMap();
  const rows = db
    .prepare(
      `select l.*,s.paper,s.music,t.face,t.ruled,sl.wax,sc.deliver_at,coalesce(sc.delivered,1) as delivered,
      case when author=? then (l.opened=2 or l.receipt!='') else (l.opened>0) end as seen,
      m.star,m.alarm
      from letters l
      left join marks m on l.id=m.lid and m.uid=?
      left join stationery s on s.lid=l.id
      left join lettering t on t.lid=l.id
      left join seals sl on sl.lid=l.id
      left join schedules sc on sc.lid=l.id
      where l.author=? or coalesce(sc.delivered,1)=1
      order by created desc,l.rowid desc`,
    )
    .all(uid, uid, uid);
  const letters = rows.map((l, idx) => {
    const bodyText = l.body || "";
    const keepBody =
      !inlineLimit || idx < inlineLimit || !l.seen || l.delivered === 0;
    const item = { ...l };
    delete item.opened;
    delete item.deliver_at;
    delete item.delivered;
    item.wax = l.wax || "";
    item.deliverAt = l.deliver_at || 0;
    item.pendingDelivery = l.delivered === 0;
    item.photos = photoMap.get(l.id) ?? [];
    item.bodyLength = bodyText.length;
    item.bodyLoaded = keepBody;
    if (!keepBody) {
      item.snippet = bodyText.slice(0, 120);
      item.body = "";
    }
    return item;
  });
  if (includeSamples) {
    const samples = db
      .prepare(
        "select s.id,s.title,s.body,s.created,s.seen,coalesce(s.receipt,'') as receipt,m.star,m.alarm from samples s left join marks m on s.uid=m.uid and s.id=m.lid where s.uid=?",
      )
      .all(uid);
    for (const sample of samples)
      letters.push({
        ...sample,
        author: 0,
        pen: "Epistola · 试投",
        stamp: 3,
        parent: "",
        paper: "alpine",
        music: "porch",
        face: "pen",
        ruled: 1,
        wax: "snow",
        deliverAt: 0,
        pendingDelivery: false,
        photos: photoMap.get(sample.id) ?? [],
        bodyLength: (sample.body || "").length,
        bodyLoaded: true,
      });
    if (samples.length) letters.sort((a, b) => b.created - a.created);
  }
  return letters;
}
function parsePhotos(list) {
  if (list === undefined) return [];
  check(Array.isArray(list) && list.length <= 4, "一封信最多附 4 张插图");
  return list.map(parsePhoto);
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
          path.startsWith("/assets/") || path.startsWith("/post-v2/")
            ? "public,max-age=31536000,immutable"
            : "no-cache",
      });
      return res.end(file[1]);
    }
    let p = {};
    const post = req.method === "POST";
    const photoReq = req.method === "GET" && path.startsWith("/api/photo/");
    const letterReq = req.method === "GET" && path.startsWith("/api/letter/");
    const lettersReq = req.method === "GET" && path === "/api/letters";
    check(
      post ||
        (req.method === "GET" && path === "/api/state") ||
        photoReq ||
        letterReq ||
        lettersReq,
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
      const limit =
        path === "/api/send" || path === "/api/draft" ? 1800000 : 300000;
      let chunks = [],
        size = 0;
      for await (const c of req) {
        size += c.length;
        check(size < limit, "内容体积超出限制", 413);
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
    if (!post) releaseScheduled(db);
    if (photoReq) {
      const pid = path.slice("/api/photo/".length);
      check(/^[a-zA-Z0-9_-]{4,64}$/.test(pid), "插图不存在", 404);
      const photo = get("select lid,mime,data from photos where id=?", pid);
      check(photo && canAccessLetter(photo.lid, uid), "插图不存在", 404);
      res.writeHead(200, {
        "Content-Type": photo.mime,
        "Cache-Control": "private, max-age=31536000, immutable",
      });
      return res.end(Buffer.from(photo.data));
    }
    if (letterReq) {
      const lid = path.slice("/api/letter/".length);
      check(/^[a-zA-Z0-9_-]{4,64}$/.test(lid), "信件不存在", 404);
      check(canAccessLetter(lid, uid), "信件不存在", 404);
      const item = buildLetters(uid, {
        includeSamples: lid.startsWith("sample-"),
        inlineLimit: 0,
      }).find((x) => x.id === lid);
      check(item, "信件不存在", 404);
      return json({ letter: item });
    }
    if (lettersReq) {
      const url = new URL(req.url, origin);
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const year = url.searchParams.get("year") || "";
      let list = buildLetters(uid, { includeSamples: false, inlineLimit: 0 });
      if (year && /^\d{4}$/.test(year))
        list = list.filter(
          (l) => String(new Date(l.created).getFullYear()) === year,
        );
      if (q)
        list = list.filter((l) =>
          [l.title, l.pen, l.body].join(" ").toLowerCase().includes(q),
        );
      return json({ letters: list });
    }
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
      const letters = buildLetters(uid, {
        includeSamples: true,
        inlineLimit: INLINE_BODY_LIMIT,
      });
      const body = JSON.stringify({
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
        excerpts: db
          .prepare(
            "select id,lid,quote,note,created from excerpts where uid=? order by created desc",
          )
          .all(uid),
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
      const etag = 'W/"' + digest(body).slice(0, 24) + '"';
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, { ETag: etag });
        return res.end();
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        ETag: etag,
      });
      return res.end(body);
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
        parsePhotos(d.photos);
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
    } else if (path === "/api/excerpt") {
      const lid = str(p.lid, 64, true);
      check(canAccessLetter(lid, uid), "信件不存在", 404);
      const quote = str(p.quote, 400, true);
      check(quote.length >= 2, "请至少摘录两个字");
      const note = str(p.note ?? "", 120);
      const count = get("select count(*) n from excerpts where uid=?", uid).n;
      check(count < 500, "摘录本已达上限");
      const eid = randomUUID();
      run(
        "insert into excerpts values(?,?,?,?,?,?)",
        eid,
        uid,
        lid,
        quote,
        note,
        Date.now(),
      );
      return json({ id: eid });
    } else if (path === "/api/excerpt-delete") {
      const eid = str(p.id, 64, true);
      run("delete from excerpts where id=? and uid=?", eid, uid);
    } else if (path === "/api/cancel-schedule") {
      const lid = str(p.id, 64, true);
      atomic(db, () => {
        const l = get("select author from letters where id=?", lid);
        check(l && l.author === uid, "信件不存在", 404);
        const sc = get("select delivered from schedules where lid=?", lid);
        check(sc && sc.delivered === 0, "这封信已送达对方，无法取消", 409);
        run("delete from schedules where lid=?", lid);
        run("delete from photos where lid=?", lid);
        run("delete from stationery where lid=?", lid);
        run("delete from lettering where lid=?", lid);
        run("delete from seals where lid=?", lid);
        run("delete from marks where lid=?", lid);
        run("delete from excerpts where lid=?", lid);
        run("delete from letters where id=?", lid);
      });
    } else {
      const id = str(p.id, 64, true);
      if (id.startsWith("sample-")) {
        check(
          get("select id from samples where id=? and uid=?", id, uid),
          "信件不存在",
          404,
        );
        if (path === "/api/open") {
          run("update samples set seen=1 where uid=? and id=?", uid, id);
          return json({});
        }
        if (path === "/api/receipt") {
          run(
            "update samples set seen=1, receipt=? where uid=? and id=? and coalesce(receipt,'')=''",
            str(p.text, 40, true),
            uid,
            id,
          );
          return json({});
        }
        check(path === "/api/mark", "试投信不支持此操作", 403);
      }
      const l = get("select * from letters where id=?", id);
      atomic(db, () => {
        if (path === "/api/send") {
          const face = p.face ?? "song",
            ruled = p.ruled ?? (p.paper === "blank" ? 0 : 1);
          check(
            ["song", "brush", "pen"].includes(face) && [0, 1].includes(ruled),
          );
          const paper = p.paper ?? "classic",
            music = p.music ?? "",
            wax = p.wax ?? "",
            deliverAt = p.deliverAt ?? 0;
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
              ALLOWED_MUSIC.includes(music) &&
              ALLOWED_WAX.includes(wax),
          );
          check(
            deliverAt === 0 ||
              (Number.isSafeInteger(deliverAt) &&
                deliverAt > Date.now() &&
                deliverAt < Date.now() + 5 * 366 * 86400000),
            "定时送达请选择未来的时间（五年内）",
          );
          check(/^[a-f0-9-]{36}$/.test(id) && [0, 1, 2, 3].includes(p.stamp));
          const title = str(p.title, 100) || "无题",
            body = str(p.body, 50000, true),
            pen = str(p.pen, 24) || u.name,
            parent = str(p.parent, 64);
          const photos = parsePhotos(p.photos);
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
            const prevSeal = get("select wax from seals where lid=?", id);
            check(
              (prevSeal?.wax ?? "") === wax,
              "寄出的火漆印章已不同，请另起一封",
              409,
            );
            const prevSc = get(
              "select deliver_at from schedules where lid=?",
              id,
            );
            check(
              (prevSc?.deliver_at ?? 0) === deliverAt,
              "寄出的投递时间已不同，请另起一封",
              409,
            );
            const oldPhotos = db
              .prepare(
                "select mime,data,caption from photos where lid=? order by idx asc",
              )
              .all(id);
            check(
              oldPhotos.length === photos.length &&
                oldPhotos.every(
                  (op, idx) =>
                    op.mime === photos[idx].mime &&
                    (op.caption || "") === photos[idx].caption &&
                    Buffer.from(op.data).equals(photos[idx].data),
                ),
              "寄出的插图已不同，请另起一封",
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
          check(!parent || canAccessLetter(parent, uid));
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
          if (wax) run("insert into seals values(?,?)", id, wax);
          if (deliverAt > 0)
            run("insert into schedules values(?,?,0)", id, deliverAt);
          photos.forEach((ph, idx) =>
            run(
              "insert into photos values(?,?,?,?,?,?)",
              randomUUID(),
              id,
              idx,
              ph.mime,
              ph.data,
              ph.caption,
            ),
          );
          if (!deliverAt) enqueue(db, other, "letter", id);
          return;
        }
        check(canAccessLetter(id, uid), "信件不存在", 404);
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
