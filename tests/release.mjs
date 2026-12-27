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
    await p.getByRole("heading", { name: "来日方长", exact: true }).waitFor();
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
  a.on("dialog", (d) => d.accept());
  await a.getByLabel("同步我的草稿").check();
  await a.getByRole("button", { name: "紫藤庭院" }).click();
  await a.getByText("龙藏手书").click();
  await a.getByLabel("随信音乐").selectOption("porch");
  await a.getByLabel("信件正文").fill("发行包验证");
  await a.getByLabel("添加信内插图").setInputFiles("public/letter.webp");
  await a.getByLabel("第 1 张插图附言").fill("雪后小径");
  await a.getByText("已同步到云端").waitFor();
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  phone.setDefaultTimeout(10000);
  phone.on("dialog", (d) => d.accept());
  await phone.goto(ORIGIN);
  await phone.getByLabel("账号", { exact: true }).fill("test-user-0");
  await phone.getByLabel("密码", { exact: true }).fill("synthetic-password");
  await phone.getByText("进入书桌").click();
  await phone.getByRole("link", { name: /草稿/ }).click();
  await phone.getByLabel("同步我的草稿").check();
  await phone.getByText("未命名草稿").click();
  assert.equal(await phone.getByLabel("信件正文").inputValue(), "发行包验证");
  await phone.getByLabel("信件正文").fill("从手机续写的信");
  await phone.getByText("已同步到云端").waitFor();
  await a.getByLabel("信件正文").fill("电脑上的不同修改");
  await a.getByText(/已另存为副本/).waitFor();
  await phone.getByText("装入信封").click();
  await phone.getByText("确认寄出").click();
  await phone
    .locator(".status")
    .filter({ hasText: "已送达" })
    .waitFor({ state: "attached" });
  await b.reload();
  await b.getByText("拆阅来信").click();
  await b.getByRole("button", { name: "拆开信封", exact: true }).waitFor();
  // Before unsealing, sender should still see 已送达
  await phone.reload();
  await phone
    .locator(".status")
    .filter({ hasText: "已送达" })
    .waitFor({ state: "attached" });
  await b.getByRole("button", { name: "拆开信封", exact: true }).click();
  await b.getByText("从手机续写的信").waitFor();
  await b.locator(".specimen.hand-pen").waitFor();
  await b.locator('.printCard img[src^="/api/photo/"]').waitFor();
  await b.getByText("雪后小径").waitFor();
  await b.waitForFunction(
    () => document.querySelector("audio")?.currentTime > 0,
  );
  await b.locator("audio").evaluate((a) => {
    a.currentTime = a.duration - 0.5;
  });
  await b.waitForFunction(() => {
    const a = document.querySelector("audio");
    return a.loop && !a.paused && a.currentTime > 0 && a.currentTime < 3;
  });
  console.log("暮色小径：到达结尾后自动回到开头继续播放");
  await b.evaluate(() => document.fonts.ready);
  await b.waitForTimeout(800);
  await b.screenshot({
    path: "output/playwright/live-paper.png",
    fullPage: true,
    style: "nav,.toast{visibility:hidden!important}",
  });
  await phone.reload();
  await phone
    .locator(".status")
    .filter({ hasText: "已拆阅" })
    .waitFor({ state: "attached" });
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
