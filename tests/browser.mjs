import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "epistola-ui-"));
const server = spawn(process.execPath, ["server.mjs", "--demo"], {
  env: { ...process.env, DATA_DIR: dir, PORT: "45180" },
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome" });
  mkdirSync("output/playwright", { recursive: true });
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const shot = async (name) => {
    await p.waitForTimeout(420);
    await p.screenshot({
      path: "output/playwright/" + name + ".png",
      fullPage: true,
    });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name,
    );
  };
  await p.goto("http://127.0.0.1:45180");
  await p.getByText("有一封新来信").waitFor();
  assert(
    await p.locator('link[rel="manifest"]').getAttribute("href"),
    "manifest link",
  );
  await shot("mobile");
  await p.setViewportSize({ width: 1366, height: 900 });
  await shot("home");
  await click("拆阅来信");
  await p.getByRole("button", { name: "拆开信封", exact: true }).waitFor();
  await shot("sealed");
  await click("拆开信封");
  await p.waitForTimeout(520);
  await p.screenshot({ path: "output/playwright/unseal-mid.png" });
  await p.getByRole("button", { name: "盖回执", exact: true }).waitFor();
  await shot("desktop-read");
  await click("盖回执");
  await click("寄出回执");
  await p.locator(".seal").waitFor();
  await click("收摘录");
  await p.getByLabel("摘录内容").fill("把那一刻的湖水寄给你。");
  await p.getByLabel("摘录随记").fill("很温柔的结尾");
  await click("保存摘录");
  await p.getByText("已收入摘录本").waitFor();
  await click("重看信封");
  await p.getByRole("button", { name: "拆开信封", exact: true }).waitFor();
  await click("拆开信封");
  await p.getByRole("button", { name: "写回信", exact: true }).waitFor();
  await click("写回信");
  await p.getByLabel("信件正文").fill("这是一段测试回信。\n\n今天天气很好。");
  await p.locator(".stationery").getByLabel("山茶", { exact: true }).click();
  await p.getByLabel("添加信内插图").setInputFiles("public/letter.webp");
  await p.getByLabel("第 1 张插图附言").fill("湖边黄昏");

  await click("松间");
  await p.getByRole("button", { name: "新月星辉" }).click();
  await p.getByLabel("随信音乐").selectOption("rain");
  await p.reload();
  assert((await p.getByLabel("信件正文").inputValue()).includes("测试回信"));
  assert.equal(await p.getByLabel("第 1 张插图附言").inputValue(), "湖边黄昏");
  await shot("editor");
  await p.setViewportSize({ width: 360, height: 800 });
  await p.context().setOffline(true);
  await p.getByLabel("信件正文").fill("合成信件 · 离线续写");
  await p.context().setOffline(false);
  await p.reload();
  assert.equal(
    await p.getByLabel("信件正文").inputValue(),
    "合成信件 · 离线续写",
  );
  await click("装入信封");
  await shot("preview");
  await click("确认寄出");
  await p.getByText("最近往来").waitFor();
  await click("演示 · 切换为远舟");
  await p.getByText("演示 · 切换为林川").waitFor();
  await p.locator(".bell sup").waitFor();
  await p.getByRole("link", { name: "提醒", exact: true }).click();
  await p.locator(".notice").first().waitFor();
  await shot("notices");
  await p.locator(".notice").first().click();
  await p.getByRole("button", { name: "拆开信封", exact: true }).waitFor();
  await click("拆开信封");
  await p.getByText("合成信件 · 离线续写").waitFor();
  await p.locator(".paper.page-lake").waitFor();
  await p.locator('.printCard img[src^="/api/photo/"]').waitFor();
  await p.getByText("湖边黄昏").waitFor();
  await p.locator(".printTrigger").first().click();
  await p.locator(".lightbox img").waitFor();
  await p.getByLabel("关闭大图").click();
  await p.waitForFunction(
    () => document.querySelector("audio")?.currentTime > 0,
  );
  await click("静音");
  assert(await p.locator("audio").evaluate((a) => a.muted));
  await click("开声");
  await click("暂停");
  await click("播放");
  await click("收藏信件");
  await p.getByLabel("取消收藏").waitFor();
  await click("切换夜间阅读");
  await shot("night");
  await click("切换夜间阅读");
  await shot("read");
  await p.getByText("回信匣").click();
  await p.getByRole("link", { name: /书信册/ }).click();
  await p.getByText("往来书信集").waitFor();
  await shot("book");
  await p.getByText("回信匣").click();
  await click("收藏");
  await p.getByLabel("搜索信件").fill("离线续写");
  await p.locator(".row").waitFor();
  assert.equal(await p.locator(".row").count(), 1);
  await p.getByLabel("个人设置").click();
  await p.getByLabel("近期状态").fill("读到第七章");
  await p.getByLabel("选择头像").setInputFiles("public/seal.png");
  await p.locator("img.portrait").waitFor();
  await p.getByText(/最近在……/).click();
  await p.getByLabel("最近在读").fill("冬夜游记");
  await click("保存名片");
  await p.getByText("名片已保存").waitFor();
  const download = p.waitForEvent("download");
  await click("导出 JSON");
  assert.equal((await download).suggestedFilename(), "Epistola.json");
  await p.getByText("信笺样本").click();
  await p.getByRole("status").waitFor({ state: "hidden", timeout: 6000 });
  await p.setViewportSize({ width: 390, height: 1360 });
  await p.getByRole("button", { name: "打开橄榄手札" }).click();
  for (const [i, name] of [
    "橄榄手札",
    "山茶花笺",
    "远海来信",
    "星夜观测",
    "紫藤庭院",
    "雪松木屋",
  ].entries()) {
    await click(name);
    if (i === 3) await click("马善政毛笔");
    if (i === 4) await click("龙藏手书");
    if (i === 5) await click("原版宋体");
    await p.waitForTimeout(500);
    await p.locator(".specimen").screenshot({
      style: "nav {visibility:hidden!important}",
      path: "output/playwright/paper" + i + ".png",
    });
  }
  await click("看长信");
  await click("去横线");
  await shot("longpaper");
  await click("放回信封");
  await shot("envelopes");
  const proof = await browser.newPage({
    viewport: { width: 1150, height: 872 },
  });
  const { pathToFileURL } = await import("node:url");
  const names = ["Olea · 橄榄手札", "Camellia · 山茶花笺", "Marina · 远海来信"];
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    "output/playwright/proof.html",
    "<!doctype html><meta charset=utf-8><style>body{margin:0;display:flex;justify-content:space-evenly;background:#452d1f;color:#ffefd5;font:21px Georgia,SimSun;text-align:center}img{display:block;margin:22px 0;box-shadow:0 6px 12px #26140980}</style>" +
      names
        .map((n, i) => '<div><img src="paper' + i + '.png">' + n + "</div>")
        .join(""),
  );
  await proof.goto(
    pathToFileURL(join(process.cwd(), "output/playwright/proof.html")).href,
  );
  await proof.screenshot({ path: "output/playwright/stationery.png" });
  await proof.locator("img").evaluateAll((imgs) =>
    Promise.all(
      imgs.map((img, i) => {
        img.src = "paper" + (i + 3) + ".png";
        img.parentElement.lastChild.nodeValue = [
          "Nocturne · 星夜观测",
          "Wisteria · 紫藤庭院",
          "Alpine · 雪松木屋",
        ][i];
        return img.decode();
      }),
    ),
  );
  await proof.screenshot({
    path: "output/playwright/second-series.png",
    fullPage: true,
  });
  await click("演示 · 切换为林川");
  await p.getByText("演示 · 切换为远舟").waitFor();
  await p.getByRole("link", { name: "信匣" }).click();
  await p.getByRole("link", { name: /摘录本/ }).click();
  await p.getByText("把那一刻的湖水寄给你。").waitFor();
  await shot("excerpts");
  await p.getByRole("button", { name: /回到原信/ }).click();
  await p.locator("mark.excerptMark").waitFor();
  await p.getByRole("link", { name: "书桌" }).click();
  await p.locator("a.friend").click();
  await p.getByText("冬夜游记").waitFor();
  assert.deepEqual(errors, []);
  console.log("浏览器双人往返、草稿、收藏搜索、导出与布局检查通过");
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
