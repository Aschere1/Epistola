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
  const id = crypto.randomUUID(),
    letter = {
      id,
      title: "Test",
      body: "<script>模拟</script>",
      parent: "",
      pen: "羽",
      stamp: 1,
    };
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
  assert.equal((await state(A))[0].seen, 0);
  await call("send", letter, A);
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
  process.env.DATA_DIR = dir;
  db = openDB();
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
