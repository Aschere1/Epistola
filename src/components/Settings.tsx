import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Download,
  LogOut,
  Moon,
  Quote,
  RefreshCw,
  Sun,
} from "lucide-react";
import { fetchLetters } from "../api";
import { date, go, type Props } from "../types";
import { PasswordSettings } from "./Auth";
import { ProfileEdit } from "./Profile";

export function Preferences({
  say,
  state,
  act,
  night,
  toggle,
}: Props & { night: boolean; toggle: () => void }) {
  const { user: u, demo } = state;
  const [v, V] = useState(u);
  const [exporting, setExporting] = useState(false);

  async function download(json: boolean) {
    setExporting(true);
    try {
      const hasUnloaded = state.letters.some((l) => l.bodyLoaded === false);
      const source = hasUnloaded ? await fetchLetters() : state.letters;
      const realLetters = source.filter(
        (l) => l.author !== 0 && !l.pendingDelivery,
      );
      const txt = json
        ? JSON.stringify(realLetters, null, 2)
        : realLetters
            .slice()
            .reverse()
            .map(
              (l) =>
                l.title +
                "\n" +
                date(l.created) +
                " · " +
                l.pen +
                "\n\n" +
                l.body +
                (l.photos?.length
                  ? "\n\n[随信插图 " + l.photos.length + " 张]"
                  : "") +
                (l.receipt ? "\n\n回执 · " + l.receipt : ""),
            )
            .join("\n\n──────────\n\n");
      const url = URL.createObjectURL(
        new Blob([txt], {
          type: json ? "application/json" : "text/plain;charset=utf-8",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "Epistola." + (json ? "json" : "txt");
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch {
      say("拉取完整存档失败，请联网后重试");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="sheet">
      <div className="heading">
        <h2>个人设置</h2>
        <small>PREFERENCES</small>
        <a href="#samples">
          信笺样本 <ArrowRight />
        </a>
      </div>
      <ProfileEdit state={state} act={act} say={say} />
      <div className="panel">
        <label>
          称呼与默认落款
          <input
            value={v.name}
            maxLength={24}
            onChange={(e) => V({ ...v, name: e.target.value })}
          />
        </label>
        <h3>新信与书签提醒</h3>
        <select
          aria-label="通知方式"
          value={v.notify}
          onChange={(e) => V({ ...v, notify: e.target.value })}
        >
          {state.channels.map((c) => (
            <option key={c} value={c}>
              {c === "wechat"
                ? "微信 · PushPlus"
                : c === "mail"
                  ? "电子邮件"
                  : "仅在站内查看"}
            </option>
          ))}
        </select>
        <p>
          {demo
            ? "演示环境不会向外发送任何消息。"
            : state.channels.length === 1
              ? "新信、回执和到期书签会在站内铃铛中显示。尚未绑定微信或邮箱，关掉网页后不会推送。"
              : "第三方仅接收通用提示和站点地址。"}
        </p>
        <label>
          <input
            type="checkbox"
            checked={!!v.receipts}
            onChange={(e) => V({ ...v, receipts: +e.target.checked })}
          />{" "}
          收到回执也发送站外通知
        </label>
        <div className="tools">
          <button
            className="primary"
            disabled={!v.name.trim()}
            onClick={() => act("settings", v, "已保存")}
          >
            保存设置
          </button>
          {u.notify !== "off" && (
            <button onClick={() => act("test", {}, "渠道已受理，请查看手机")}>
              试投通知
            </button>
          )}
          {!!state.failed && (
            <button onClick={() => act("retry", {}, "已加入重试队列")}>
              重试 {state.failed} 条通知
            </button>
          )}
        </div>
      </div>
      <div className="panel">
        <h3>阅读与存档</h3>
        <div className="tools">
          <button onClick={toggle}>
            {night ? <Sun /> : <Moon />}
            {night ? "日间" : "夜间"}阅读
          </button>
          <button onClick={() => go("excerpts")}>
            <Quote />
            我的摘录本
            {state.excerpts?.length ? " (" + state.excerpts.length + ")" : ""}
          </button>
          <button onClick={() => go("book")}>
            <BookOpen />
            年度书信册 · PDF
          </button>
        </div>
        <p>
          导出已送达的往来信件，不含草稿、时光信和试投信。文件为明文，请妥善保存。
        </p>
        <div className="tools">
          <button disabled={exporting} onClick={() => void download(false)}>
            <Download />
            导出文集 TXT
          </button>
          <button disabled={exporting} onClick={() => void download(true)}>
            <Download />
            导出 JSON
          </button>
        </div>
      </div>
      <div className="panel">
        <h3>桌面入口</h3>
        <p>
          用手机系统浏览器打开本站，在菜单中选择「添加至桌面」或「添加到主屏幕」，即可作为独立应用全屏打开。微信内请先选择在浏览器打开。
        </p>
        {demo ? (
          <button
            onClick={async () => {
              if (await act("login", { uid: 3 - u.id })) go("desk");
            }}
          >
            <RefreshCw />
            切换为{state.partner}
          </button>
        ) : (
          <>
            <PasswordSettings user={u} act={act} say={say} />
            <p>退出后本机草稿仍会保留。仅在可信设备上使用。</p>
            <div className="tools">
              <button onClick={() => act("logout", {})}>
                <LogOut />
                退出此设备
              </button>
              <button onClick={() => act("logout", { all: true })}>
                退出所有设备
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
