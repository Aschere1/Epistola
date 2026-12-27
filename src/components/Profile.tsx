import { useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { compressSquareAvatar } from "../api";
import { recent, type LoggedInState, type Props } from "../types";
import { Portrait } from "./Brand";

export function FriendCard({
  state,
  full = false,
}: {
  state: LoggedInState;
  full?: boolean;
}) {
  const p = state.friend,
    n = state.partner;
  const inner = (
    <>
      <Portrait p={p} name={n} />
      <div>
        <b>{n}</b>{" "}
        {p.online !== null && (
          <span className={p.online ? "online" : "muted"}>
            {p.online ? "● 近两分钟在线" : "暂离"}
          </span>
        )}
        <p>{p.mood || p.signature || "来日方长，慢慢写吧。"}</p>
      </div>
    </>
  );
  return full ? (
    <section className="visiting">
      <div className="friend">{inner}</div>
      {p.signature && p.mood && <h3>“{p.signature}”</h3>}
      <article>{p.bio || "还没有写下介绍。"}</article>
      {recent.some(([k]) => p[k]) && (
        <dl className="recents">
          {recent.map(([k, label]) =>
            p[k] ? (
              <div key={k}>
                <dt>{label}</dt>
                <dd>{p[k]}</dd>
              </div>
            ) : null,
          )}
        </dl>
      )}
      <a href="#settings">
        编辑我的名片 <ArrowRight />
      </a>
    </section>
  ) : (
    <a className="friend" href="#friend">
      {inner}
      <ChevronRight />
    </a>
  );
}

export function ProfileEdit({
  state,
  act,
  say,
}: Pick<Props, "state" | "act" | "say">) {
  const [p, V] = useState({
    reading: "",
    listening: "",
    thinking: "",
    weather: "",
    ...state.profile,
  });
  async function portrait(file: File) {
    try {
      const avatar = await compressSquareAvatar(file);
      V((prev) => ({ ...prev, avatar }));
    } catch {
      say("请选择 12 MB 内的 JPG、PNG 或 WebP 图片");
    }
  }
  return (
    <section className="panel profile">
      <h3>我的名片</h3>
      <div className="tools">
        <Portrait p={p} name={state.user.name} />
        <label className="picker">
          更换头像
          <input
            aria-label="选择头像"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void portrait(f);
            }}
          />
        </label>
        {p.avatar && (
          <button onClick={() => V({ ...p, avatar: "" })}>移除头像</button>
        )}
      </div>
      <label>
        近期状态
        <input
          placeholder="最近在读一本旧书…"
          maxLength={45}
          value={p.mood}
          onChange={(e) => V({ ...p, mood: e.target.value })}
        />
      </label>
      <details className="recentEdit">
        <summary>最近在……　阅读、音乐、想法与天气</summary>
        <p>只写想分享的几项，留空就不显示。</p>
        {recent.map(([k, n]) => (
          <label key={k}>
            {n}
            <input
              value={p[k]}
              maxLength={96}
              onChange={(e) => V({ ...p, [k]: e.target.value })}
            />
          </label>
        ))}
      </details>
      <label>
        个性签名
        <input
          maxLength={64}
          value={p.signature}
          onChange={(e) => V({ ...p, signature: e.target.value })}
        />
      </label>
      <label>
        个人介绍
        <textarea
          maxLength={260}
          value={p.bio}
          onChange={(e) => V({ ...p, bio: e.target.value })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!p.share}
          onChange={(e) => V({ ...p, share: +e.target.checked })}
        />{" "}
        让对方看到我最近是否在线
      </label>
      <p>
        仅显示近期是否打开网站，不显示阅读哪封信或最后上线时间。头像、签名和近况保存后对方可见。
      </p>
      <button
        className="primary"
        onClick={() => act("profile", p, "名片已保存")}
      >
        保存名片
      </button>
    </section>
  );
}
