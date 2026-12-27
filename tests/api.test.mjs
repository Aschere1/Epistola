import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { openDB, key } from "../db.mjs";
import { tick } from "../notify.mjs";
test("双账户、投递隔离、通知重试与备份恢复", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "epistola-test-"));
  const port = "45179",
    origin = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    PORT: port,
    ORIGIN: origin,
    DATA_DIR: dir,
    BACKUP_DIR: dir,
    BACKUP_KEY: key(),
    SMTP_HOST: "localhost",
    SMTP_USER: "unit",
    SMTP_PASS: "unit",
    EMAIL_2: "test@example.invalid",
  };
  const cli = (...args) =>
    execFileSync(process.execPath, args, {
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  const [a, b] = cli("accounts.mjs")
    .trim()
    .split(/\r?\n/)
    .map((x) => x.split(" ").at(-1));
  const cp = spawn(process.execPath, ["server.mjs"], { env });
  let db;
  t.after(async () => {
    db?.close();
    if (cp.exitCode === null) {
      const exited = once(cp, "exit");
      cp.kill();
      await exited;
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  await once(cp.stdout, "data");
  const call = (path, body, cookie = "", status = 200, src = origin) =>
    fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Origin: src, cookie },
      body: JSON.stringify(body),
    }).then(async (r) => {
      assert.equal(r.status, status, path);
      return ["login", "claim"].includes(path)
        ? r.headers.get("set-cookie")?.split(";")[0]
        : r.json();
    });
  await call("login", { uid: 1, secret: "fake" }, "", 403);
  await call("login", { secret: a }, "", 403, "https://wrong.invalid");
  const csrf = (await call("state")).csrf;
  const mobile = async (headers) =>
    fetch(origin + "/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        ...headers,
      },
      body: "{}",
    });
  assert.equal((await mobile({})).status, 403);
  assert.equal((await mobile({ "x-epistola-request": csrf })).status, 403);
  assert.match(
    (
      await (
        await mobile({ Origin: "null", "x-epistola-request": csrf })
      ).json()
    ).error,
    /账号/,
  );
  assert.match((await (await mobile({ Origin: origin })).json()).error, /账号/);
  assert.equal(
    (
      await mobile({
        Origin: "https://wrong.invalid",
        "x-epistola-request": csrf,
      })
    ).status,
    403,
  );
  assert.equal((await call("state")).letters, undefined);
  const manifestRes = await fetch(origin + "/manifest.webmanifest");
  assert.equal(manifestRes.status, 200);
  assert.match(manifestRes.headers.get("content-type") || "", /manifest\+json/);
  const swRes = await fetch(origin + "/sw.js");
  assert.equal(swRes.status, 200);
  assert.match(swRes.headers.get("content-type") || "", /javascript/);

  const alpha = { login: "TesterA", password: "a-very-long-test-password" },
    beta = { login: "testerB", password: "pass1234" };
  await call("claim", { ...alpha, secret: a, password: "1234567" }, "", 400);
  const A = await call("claim", { ...alpha, secret: a });
  await call("claim", { ...beta, secret: a }, "", 403);
  await call("claim", { ...alpha, secret: b }, "", 409);
  const B = await call("claim", { ...beta, secret: b });
  await call("login", { secret: a }, "", 403);
  await call("login", { ...alpha, password: "bad" }, "", 403);
  const second = await call("login", {
    ...alpha,
    login: "testera",
    remember: true,
  });
  assert.equal((await call("state", undefined, second)).user.id, 1);

  // Verify ETag 304 caching on /api/state
  const etagRes1 = await fetch(origin + "/api/state", {
    headers: { cookie: A },
  });
  assert.equal(etagRes1.status, 200);
  const etag1 = etagRes1.headers.get("etag");
  assert(etag1 && etag1.startsWith('W/"'));
  const etagRes2 = await fetch(origin + "/api/state", {
    headers: { cookie: A, "If-None-Match": etag1 },
  });
  assert.equal(etagRes2.status, 304);

  const state = async (c) => (await call("state", undefined, c)).letters;
  const profile = {
    avatar: "",
    signature: "海边",
    bio: "测试",
    mood: "在看书",
    share: 0,
  };
  await call("profile", profile, A);
  assert.equal((await call("state", undefined, B)).friend.online, null);
  await call("profile", { ...profile, share: 1 }, A);
  await fetch(origin + "/api/state", {
    headers: { cookie: A, "x-epistola-visible": "1" },
  });
  const friend = (await call("state", undefined, B)).friend;
  assert.equal(friend.online, true);
  assert.equal(friend.signature, "海边");
  assert.equal(friend.login, undefined);
  await call("profile", profile, A);
  assert.equal((await call("state", undefined, B)).friend.online, null);
  const fakeJpeg =
    "data:image/jpeg;base64," +
    Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
      0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
    ]).toString("base64");
  const id = crypto.randomUUID(),
    letter = {
      id,
      title: "Test",
      body: "<script>模拟</script>",
      parent: "",
      pen: "羽",
      stamp: 1,
      wax: "moon",
      music: "rain",
      photos: [{ data: fakeJpeg, caption: "黄昏河岸" }],
    };
  await call(
    "send",
    {
      ...letter,
      id: crypto.randomUUID(),
      photos: [
        {
          data: "data:image/jpeg;base64,bm90YWpwZWdmaWxlMTIzNDU2",
          caption: "bad",
        },
      ],
    },
    A,
    400,
  );
  await call("settings", { name: "月", notify: "mail" }, B);
  const value = { ...letter, created: Date.now() };
  await call("draft", { id, value, revision: 0 }, A);
  const drafts = async (c) => (await call("state", undefined, c)).drafts;
  assert.equal((await drafts(B)).length, 0);
  assert.equal((await drafts(A))[0].value.body, letter.body);
  await call(
    "draft",
    { id, value: { ...value, body: "another change" }, revision: 0 },
    A,
    409,
  );
  await call("draft", { id, value: null, revision: 0 }, A, 409);
  await call("send", letter, A, 409);
  letter.revision = 1;
  await call("send", letter, "", 401);
  await call("send", letter, A);
  assert.equal((await drafts(A))[0].value, null);
  await call("draft", { id, value, revision: 1 }, A, 409);
  const sentLetters = await state(A);
  assert.equal(sentLetters[0].seen, 0);
  assert.equal(sentLetters[0].wax, "moon");
  assert.equal(sentLetters[0].music, "rain");
  assert.equal(sentLetters[0].photos.length, 1);
  assert.equal(sentLetters[0].photos[0].caption, "黄昏河岸");
  const photoId = sentLetters[0].photos[0].id;
  assert.equal((await fetch(origin + "/api/photo/" + photoId)).status, 401);
  const photoRes = await fetch(origin + "/api/photo/" + photoId, {
    headers: { cookie: B },
  });
  assert.equal(photoRes.status, 200);
  assert.equal(photoRes.headers.get("content-type"), "image/jpeg");
  await call("send", letter, A);
  await call(
    "send",
    { ...letter, photos: [{ data: fakeJpeg, caption: "改了附言" }] },
    A,
    409,
  );
  await call("send", { ...letter, body: "变更" }, A, 409);
  assert.equal((await state(B)).length, 1);
  assert.equal((await state(B))[0].seen, 0);
  const notices = async (c) => (await call("state", undefined, c)).notices;
  assert.equal((await notices(B)).length, 1);
  assert.equal((await notices(A)).length, 0);
  const through = (await notices(B))[0].seq;
  await call("dismiss", { through }, A);
  assert.equal((await notices(B)).length, 1);
  await call("dismiss", { through }, B);
  assert.equal((await notices(B)).length, 0);
  assert.equal((await state(B))[0].seen, 0);
  await call("open", { id }, B);
  await call("mark", { id, star: true, alarm: Date.now() + 90 }, B);
  await call("receipt", { id, text: "收到" }, A, 403);
  const first = (await state(A))[0];
  assert.equal(first.seen, 1);
  assert.equal(first.star, null);
  assert.equal(first.alarm, null);
  assert.equal(first.receipt, "");
  await call("receipt", { id, text: "收到" }, B);
  await call("receipt", { id, text: "覆写" }, B);
  assert.equal((await state(A))[0].receipt, "收到");
  assert.deepEqual(
    (await notices(A)).map((n) => n.kind),
    ["receipt"],
  );
  await call("send", { ...letter, id: crypto.randomUUID(), parent: id }, B);
  assert.equal((await state(A))[0].parent, id);

  // Excerpts privacy & CRUD
  const exRes = await call(
    "excerpt",
    { lid: id, quote: "<script>模拟</script>", note: "喜欢的句子" },
    B,
  );
  assert(exRes.id);
  assert.equal((await call("state", undefined, B)).excerpts.length, 1);
  assert.equal((await call("state", undefined, A)).excerpts.length, 0);
  await call("excerpt-delete", { id: exRes.id }, A);
  assert.equal((await call("state", undefined, B)).excerpts.length, 1);
  await call("excerpt-delete", { id: exRes.id }, B);
  assert.equal((await call("state", undefined, B)).excerpts.length, 0);

  // Scheduled delivery isolation, cancellation, and timed release
  const schedCancelId = crypto.randomUUID();
  await call(
    "send",
    {
      ...letter,
      id: schedCancelId,
      revision: undefined,
      title: "可取消时光信",
      deliverAt: Date.now() + 60000,
    },
    A,
  );
  assert(
    (await state(A)).some((x) => x.id === schedCancelId && x.pendingDelivery),
  );
  assert(!(await state(B)).some((x) => x.id === schedCancelId));
  await call("cancel-schedule", { id: schedCancelId }, B, 404);
  await call("cancel-schedule", { id: schedCancelId }, A);
  assert(!(await state(A)).some((x) => x.id === schedCancelId));

  const schedId = crypto.randomUUID();
  await call(
    "send",
    {
      ...letter,
      id: schedId,
      revision: undefined,
      title: "未来寄达",
      deliverAt: Date.now() + 200,
    },
    A,
  );
  const schedPhotoId = (await state(A)).find((x) => x.id === schedId).photos[0]
    .id;
  assert(!(await state(B)).some((x) => x.id === schedId));
  assert.equal(
    (await fetch(origin + "/api/letter/" + schedId, { headers: { cookie: B } }))
      .status,
    404,
  );
  assert.equal(
    (
      await fetch(origin + "/api/photo/" + schedPhotoId, {
        headers: { cookie: B },
      })
    ).status,
    404,
  );
  await wait(240);
  assert((await state(B)).some((x) => x.id === schedId && !x.pendingDelivery));
  assert.equal(
    (
      await fetch(origin + "/api/photo/" + schedPhotoId, {
        headers: { cookie: B },
      })
    ).status,
    200,
  );
  await call("cancel-schedule", { id: schedId }, A, 409);

  process.env.DATA_DIR = dir;
  db = openDB();
  // Lazy body loading when > 15 letters exist
  for (let i = 0; i < 16; i++) {
    db.prepare("insert into letters values(?,?,?,?,?,?,?,?,?,?)").run(
      "old-" + i,
      1,
      "旧信 " + i,
      "远年旧信正文关键词-" + i,
      "羽",
      0,
      "",
      Date.now() - (i + 20) * 86400000,
      "",
      2,
    );
  }
  const paged = await state(A);
  const oldest = paged.find((x) => x.id === "old-15");
  assert.equal(oldest.bodyLoaded, false);
  assert.equal(oldest.body, "");
  assert(oldest.snippet.includes("远年旧信"));
  const singleRes = await fetch(origin + "/api/letter/old-15", {
    headers: { cookie: A },
  }).then((r) => r.json());
  assert.equal(singleRes.letter.body, "远年旧信正文关键词-15");
  const searchRes = await fetch(
    origin + "/api/letters?q=" + encodeURIComponent("关键词-15"),
    { headers: { cookie: A } },
  ).then((r) => r.json());
  assert.equal(searchRes.letters.length, 1);
  assert.equal(searchRes.letters[0].id, "old-15");
  db.prepare("delete from letters where id like 'old-%'").run();
  db.prepare("delete from letters where id=?").run(schedId);
  db.prepare("delete from schedules where lid=?").run(schedId);
  db.prepare("delete from photos where lid=?").run(schedId);
  db.prepare("delete from notices where lid=?").run(schedId);
  db.prepare("delete from jobs where uid=2").run();
  // Restore clean job queue for downstream tick assertion
  db.prepare("insert into jobs(uid,kind,due) values(2,'letter',?)").run(
    Date.now() - 1000,
  );
  const sample = { id: "sample-fixture" };
  db.prepare(
    "insert into samples(uid,id,title,body,created) values(1,?,'test','test',?)",
  ).run(sample.id, Date.now());
  db.prepare(
    "insert into photos(id,lid,idx,mime,data,caption) values('sample-photo-fix',?,0,'image/jpeg',?,'试投图')",
  ).run(
    sample.id,
    Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
      0x01, 0x00, 0x00, 0x01, 0xff, 0xd9,
    ]),
  );
  assert.equal((await state(A))[0].seen, 0);
  assert.equal((await state(A))[0].photos.length, 1);
  assert.equal(
    (
      await fetch(origin + "/api/photo/sample-photo-fix", {
        headers: { cookie: A },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(origin + "/api/photo/sample-photo-fix", {
        headers: { cookie: B },
      })
    ).status,
    404,
  );
  assert(!(await state(B)).some((x) => x.id === sample.id));
  await call("open", sample, B, 404);
  await call("receipt", { ...sample, text: "已阅" }, B, 404);
  await call("open", sample, A);
  assert.equal((await state(A))[0].seen, 1);
  await call("receipt", { ...sample, text: "已阅" }, A);
  assert.equal((await state(A))[0].receipt, "已阅");
  assert.equal((await notices(B)).length, 0);
  db.prepare("delete from photos where lid=?").run(sample.id);
  db.prepare("delete from samples where id=?").run(sample.id);
  await wait(110);
  let sent = [];
  await tick(db, async (...args) => {
    sent.push(args);
    throw Error("模拟不可达");
  });
  assert.deepEqual(sent, [
    ["mail", 2, "letter"],
    ["mail", 2, "bookmark"],
  ]);
  assert((await state(B))[1].alarm < 0);
  assert.deepEqual(
    (await notices(B)).map((n) => n.kind),
    ["bookmark"],
  );
  await call("dismiss", { through }, B);
  assert.equal((await notices(B)).length, 1);
  db.exec("update jobs set due=0");
  await tick(db, async () => {});
  assert.equal(db.prepare("select count(*) n from jobs").get().n, 0);
  cli("backup.mjs");
  const file = join(
    dir,
    readdirSync(dir).find((f) => f.endsWith(".enc")),
  );
  cli("backup.mjs", file, join(dir, "restore"));
  process.env.DATA_DIR = join(dir, "restore");
  const restored = openDB();
  assert.equal(
    restored.prepare("select body from letters where id=?").get(id).body,
    letter.body,
  );
  assert.equal(restored.prepare("select * from sessions").get(), undefined);
  restored.close();
  env.BACKUP_KEY = key();
  assert.throws(() => cli("backup.mjs", file, join(dir, "invalid")));

  const password = "this-is-the-changed-password";
  await call("password", { current: "incorrect", password }, A, 403);
  await call("password", { current: alpha.password, password }, A);
  assert.equal((await call("state", undefined, second)).user, undefined);
  await call("login", alpha, "", 403);
  const newer = await call("login", { ...alpha, password });
  assert.equal((await state(newer)).length, 2);
  const rotated = cli("accounts.mjs", "1").trim().split(" ").at(-1);
  await call("login", { ...alpha, password }, "", 403);
  const reset = await call("claim", { ...alpha, secret: rotated });
  assert.equal((await state(reset)).length, 2);
  assert.equal((await state(B)).length, 2);
  await call("logout", { all: true }, reset);

  assert.equal((await call("state", undefined, A)).user, undefined);
});
