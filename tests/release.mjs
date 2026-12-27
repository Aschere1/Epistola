import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "epistola-package-"));
const ORIGIN = "http://127.0.0.1:45182";
const opts = {
  cwd: dir,
  env: { ...process.env, ORIGIN, PORT: "45182", DATA_DIR: join(dir, "store") },
};
let server, browser;
try {
  execFileSync("tar", [
    "-xzf",
    resolve("output/epistola-release.tar.gz"),
    "-C",
    dir,
  ]);
  const keys = execFileSync(process.execPath, ["accounts.mjs"], opts)
    .toString()
    .trim()
    .split(/\r?\n/)
    .map((x) => x.split(" ").at(-1));
  server = spawn(process.execPath, ["server.mjs"], opts);
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("发行包无法启动");
    }),
  ]);
  browser = await chromium.launch({ channel: "chrome" });
  const pages = [];
  for (const k of keys) {
    const p = await browser.newPage({ viewport: { width: 393, height: 851 } });
    p.setDefaultTimeout(5000);

    const login = "test-user-" + pages.length;
    await p.goto(ORIGIN + (pages.length ? "#invite=" + k : ""));
    if (!pages.length) {
      await p.getByText("首次使用，凭邀请开通").click();
      await p.getByLabel("邀请码").fill(k);
    } else {
      await p.getByLabel("邀请码").waitFor();
      assert(!p.url().includes(k));
    }
    await p.getByLabel("账号", { exact: true }).fill(login);
    await p.getByLabel("密码", { exact: true }).fill("synthetic-password");
    await p.getByLabel("确认密码").fill("synthetic-password");
    await p.getByRole("checkbox").check();
    await p.getByText("开通信箱").click();
    await p.getByRole("heading",{name:"来日方长",exact:true}).waitFor();
    assert(
      (await p.context().cookies()).some(
        (c) => c.httpOnly && c.expires * 1000 > Date.now() + 89 * 86400000,
      ),
    );
    pages.push(p);
  }
  assert.equal(pages.length, 2);
  const [a, b] = pages;
  await a.getByText("提笔写信").click();
  await a.getByLabel("信件正文").fill("发行包验证");
  await a.getByText("装入信封").click();
  await a.getByText("确认寄出").click();
  await a.getByText("已送达").waitFor({ state: "attached" });
  await b.reload();
  await b.getByText("拆阅来信").click();
  await b.getByText("发行包验证").waitFor();
  await b.getByLabel("个人设置").click();

  await b.getByText(/修改密码 ·/).click();
  await b.getByLabel("当前密码").fill("synthetic-password");
  await b.getByLabel("新密码", { exact: true }).fill("new-synthetic-password");
  await b.getByLabel("确认新密码").fill("new-synthetic-password");
  await b.getByText("确认修改密码").click();
  await b.getByLabel("账号", { exact: true }).fill("test-user-1");
  await b.getByLabel("密码", { exact: true }).fill("new-synthetic-password");
  await b.getByText("进入书桌").click();
  await b.getByLabel("个人设置").click();
  await b.getByText("退出所有设备").click();
  await b.getByText("进入书桌").waitFor();
  console.log(
    "独立发行包验证通过。已核对两账户独立登录、投递、拆信与会话撤销。",
  );
} finally {
  await browser?.close();
  if (server?.exitCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}

