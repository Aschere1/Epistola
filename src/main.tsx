import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Feather,
  Settings,
  BookOpen,
  Mail,
  MailOpen,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  Star,
  Search,
  Bookmark,
  Send,
  Trash2,
  Download,
  Sun,
  Moon,
  Reply,
  ScrollText,
  Stamp,
  RefreshCw,
  Bell,
  LogOut,
  BookMarked,
} from "lucide-react";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "./style.css";
import { thumbs } from "./thumbs";
import "./paper.css";
type Draft = {
  face?: string;
  ruled?: number;
  music?: string;
  paper?: string;
  id: string;
  title: string;
  body: string;
  pen: string;
  stamp: number;
  parent: string;
  created: number;
};
type Letter = Draft & {
  author: number;
  receipt: string;
  seen: number | null;
  star: number;
  alarm: number;
};
type User = {
  login?: string;
  id: number;
  name: string;
  notify: string;
  receipts: number;
};
type Notice = {
  seq: number;
  lid: string;
  kind: "letter" | "receipt" | "bookmark";
  created: number;
};
const noticeName = {
  letter: "新信抵达",
  receipt: "收到回执",
  bookmark: "书签提醒",
};
const recent = [
  ["reading", "最近在读"],
  ["listening", "最近在听"],
  ["thinking", "最近在想"],
  ["weather", "窗外天气"],
] as const;
type Profile = {
  reading?: string;
  listening?: string;
  thinking?: string;
  weather?: string;
  avatar: string;
  signature: string;
  bio: string;
  mood: string;
  share: number;
  online: boolean | null;
};
type State = {
  drafts?: { id: string; revision: number; value: Draft | null }[];
  profile: Profile;
  friend: Profile;
  notices?: Notice[];
  demo: boolean;
  user: User;
  partner: string;
  letters: Letter[];
  channels: string[];
  failed: number;
};
const names = ["湖畔", "灯塔", "山茶", "石桥"];
const date = (v: number) =>
  new Date(v).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
const when = (v: number) => new Date(v).toLocaleString("zh-CN");
const route = () => location.hash.slice(1) || "desk";
function go(to: string) {
  location.hash = to;
}
let csrf = "";
async function api(action: string, data?: object) {
  const r = await fetch(
    "/api/" + action,
    data
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Epistola-Request": csrf,
          },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(16000),
        }
      : {
          cache: "no-store",
          headers: { "X-Epistola-Visible": document.hidden ? "0" : "1" },
          signal: AbortSignal.timeout(12000),
        },
  );
  const result = await r.json();
  if (result.csrf) csrf = result.csrf;
  if (!r.ok) throw Object.assign(Error(result.error), { status: r.status });
  return result;
}
function Brand() {
  return (
    <a className="brand" href="#desk">
      <Feather size={34} />
      <span>Epistola</span>
    </a>
  );
}
function Postage({ n }: { n: number }) {
  return <span aria-label={names[n] + "邮票"} className={"stamp s" + n} />;
}

let invite = /^#invite=([a-zA-Z0-9_-]{32})$/.exec(location.hash)?.[1] ?? "";
if (invite) history.replaceState(null, "", location.pathname);
function Login({ act, say }: Pick<Props, "act" | "say">) {
  const [claim, C] = useState(!!invite),
    [busy, B] = useState(false);
  return (
    <div className="login">
      <form
        key={String(claim)}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const data = Object.fromEntries(f);
          if (claim && data.password !== data.repeat)
            return say("两次输入的密码不一致");
          B(true);
          const ok = await act(claim ? "claim" : "login", {
            secret: data.secret,
            login: data.login,
            password: data.password,
            remember: f.has("remember"),
          });
          if (ok) {
            invite = "";
            if (claim) go("desk");
          } else B(false);
        }}
      >
        <Brand />
        <small>PRIVATE CORRESPONDENCE</small>
        <h2>{claim ? "收下邀请" : "回到书桌"}</h2>
        {claim && (
          <>
            <p>凭一次性邀请，设置自己的账号和密码。</p>
            <input
              required
              defaultValue={invite}
              autoComplete="off"
              aria-label="邀请码"
              name="secret"
              type="password"
              placeholder="一次性邀请码"
            />
          </>
        )}
        <input
          required
          name="login"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="username"
          aria-label="账号"
          placeholder={claim ? "自选账号名或邮箱" : "账号名或邮箱"}
          minLength={2}
          maxLength={80}
        />
        {claim && <p>邮箱仅作账号名，无需验证码。请另设密码，别用邮箱密码。</p>}
        <input
          type="password"
          autoComplete={claim ? "new-password" : "current-password"}
          required
          name="password"
          aria-label="密码"
          placeholder={claim ? "设置密码，至少 8 个字符" : "密码"}
          minLength={claim ? 8 : 1}
          maxLength={256}
        />
        {claim && (
          <input
            type="password"
            autoComplete="new-password"
            required
            name="repeat"
            aria-label="确认密码"
            placeholder="再次输入密码"
            maxLength={256}
          />
        )}
        <label>
          <input name="remember" type="checkbox" />
          在这台私人设备保持登录 90 天
        </label>
        <button type="submit" disabled={busy} className="primary">
          {busy ? "请稍候…" : claim ? "开通信箱" : "进入书桌"}
          <ArrowRight />
        </button>
        <button type="button" disabled={busy} onClick={() => C(!claim)}>
          {claim ? "已有账号，返回登录" : "首次使用，凭邀请开通"}
        </button>
        {!claim && (
          <details>
            <summary>忘记密码？</summary>
            <p>
              联系站点管理员，为你的信箱重发邀请。重置会退出所有设备，保留已往书信。
            </p>
          </details>
        )}
      </form>
    </div>
  );
}
function PasswordSettings({
  user,
  act,
  say,
}: { user: User } & Pick<Props, "act" | "say">) {
  const [busy, B] = useState(false);
  return (
    <details className="change">
      <summary>修改密码 · {user.login}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (f.get("password") !== f.get("repeat"))
            return say("两次输入的密码不一致");
          B(true);
          if (
            await act(
              "password",
              { password: f.get("password"), current: f.get("current") },
              "密码已修改，请重新登录",
            )
          )
            go("desk");
          else B(false);
        }}
      >
        <input
          type="text"
          hidden
          autoComplete="username"
          name="login"
          readOnly
          value={user.login}
        />
        <input
          aria-label="当前密码"
          required
          type="password"
          autoComplete="current-password"
          name="current"
          placeholder="当前密码"
        />
        <input
          aria-label="新密码"
          minLength={8}
          maxLength={256}
          required
          type="password"
          autoComplete="new-password"
          name="password"
          placeholder="新密码，至少 8 个字符"
        />
        <input
          aria-label="确认新密码"
          maxLength={256}
          required
          type="password"
          autoComplete="new-password"
          name="repeat"
          placeholder="再次输入新密码"
        />
        <p>修改后，所有设备都需要重新登录。</p>
        <button disabled={busy} className="primary">
          确认修改密码
        </button>
      </form>
    </details>
  );
}
function App() {
  const [state, set] = useState<State>(),
    [page, P] = useState(route),
    [toast, T] = useState(""),
    [offline, O] = useState(false);
  const timer = useRef(0),
    seq = useRef(0);
  function say(msg: string) {
    T(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => T(""), 4200);
  }
  async function refresh(auto = false) {
    const n = ++seq.current;
    try {
      let s = await api("state");
      if (n !== seq.current) return;
      if (s.demo && !s.user && auto) {
        await api("login", { uid: 1 });
        return refresh();
      }
      set(s);
      O(false);
    } catch {
      O(true);
    }
  }
  useEffect(() => {
    refresh(true);
    const hash = () => {
      P(route());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);
    const poll = () => {
      if (!document.hidden) refresh();
    };
    const int = setInterval(poll, 30000);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(int);
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);
  async function act(action: string, data: object, ok?: string) {
    try {
      await api(action, { ...data, actor: state?.user?.id });
      await refresh();
      if (ok) say(ok);
      return true;
    } catch (e) {
      say(
        e instanceof TypeError || e instanceof DOMException
          ? "连接中断，请稍后重试"
          : (e as Error).message,
      );
      return false;
    }
  }
  return (
    <>
      {offline && (
        <div className="warn">
          暂时连接不上书桌，未寄出的文字请保留在本机。
          <button onClick={() => refresh(true)}>重连</button>
        </div>
      )}
      {!state ? (
        <div className="loading">
          <Brand />
        </div>
      ) : !state.user ? (
        <Login act={act} say={say} />
      ) : (
        <Desk
          refresh={refresh}
          key={state.user.id}
          {...{ state, page, say, act }}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  );
}
type Props = {
  state: State;
  page: string;
  say: (s: string) => void;
  act: (a: string, p: object, msg?: string) => Promise<boolean>;
};
function Desk({
  state,
  page,
  say,
  act,
  refresh,
}: Props & { refresh: () => Promise<void> }) {
  const { user: u, partner, letters, demo } = state;
  const [tab, id] = page.split("/");
  const prefix = "ep:" + (demo ? "sample" : "private") + u.id + ":";
  const load = () =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => JSON.parse(localStorage.getItem(k)!) as Draft)
      .sort((a, b) => b.created - a.created);
  const [drafts, D] = useState(load),
    [q, Q] = useState(""),
    [filter, F] = useState("全部"),
    [night, N] = useState(localStorage.night === "true"),
    [large, L] = useState(localStorage.large === "true");
  useEffect(() => {
    document.documentElement.classList.toggle("night", night);
    localStorage.night = night;
  }, [night]);
  useEffect(() => {
    localStorage.large = large;
  }, [large]);
  useEffect(() => {
    window.addEventListener("storage", sync);
    function sync() {
      D(load());
    }
    return () => window.removeEventListener("storage", sync);
  }, []);
  const cloudPref = "sync:" + prefix;
  const [sync, Sy] = useState(localStorage.getItem(cloudPref) === "yes");
  const [saving, Status] = useState("");
  const inFlight = useRef<Promise<void> | null>(null);
  const meta = (key: string) =>
    JSON.parse(
      localStorage.getItem(cloudPref + key) || '{"revision":0,"text":""}',
    ) as { revision: number; text: string };
  const remember = (id: string, revision: number, text: string) =>
    localStorage.setItem(cloudPref + id, JSON.stringify({ revision, text }));
  function conflict(d: Draft) {
    const fork = {
      ...d,
      id: crypto.randomUUID(),
      created: Date.now(),
      title: ("副本 · " + d.title).slice(0, 100),
    };
    localStorage.setItem(prefix + fork.id, JSON.stringify(fork));
    if (route() === "write/" + d.id) go("write/" + fork.id);
    say("另一台设备改过这封信。你的修改已另存为副本。");
  }
  useEffect(() => {
    if (!sync) return;
    let change = false;
    try {
      for (const row of state.drafts || []) {
        const m = meta(row.id);
        if (row.revision <= m.revision) continue;
        const value = localStorage.getItem(prefix + row.id),
          text = row.value ? JSON.stringify(row.value) : "";
        if (value && value !== m.text && value !== text)
          conflict(JSON.parse(value));
        if (text) localStorage.setItem(prefix + row.id, text);
        else localStorage.removeItem(prefix + row.id);
        remember(row.id, row.revision, text);
        change = true;
      }
      if (change) D(load());
    } catch {
      say("本机空间不足，请保留原设备上的草稿并释放空间");
    }
  }, [state.drafts, sync]);
  async function pushCloud() {
    if (!sync) return;
    if (inFlight.current) return inFlight.current;
    const request = async () => {
      for (const d of load()) {
        const text = JSON.stringify(d),
          m = meta(d.id);
        if (text === m.text || (!d.body && !d.title && !m.revision)) continue;
        if (localStorage.getItem(prefix + d.id) !== text) continue;
        Status("正在同步…");
        try {
          const result = await api("draft", {
            actor: u.id,
            id: d.id,
            revision: m.revision,
            value: d,
          });
          if (
            localStorage.getItem(prefix + d.id) &&
            meta(d.id).revision < result.revision
          )
            remember(d.id, result.revision, text);
        } catch (err) {
          if ((err as { status?: number }).status === 409) {
            const local = localStorage.getItem(prefix + d.id);
            if (local && meta(d.id).revision === m.revision) {
              conflict(JSON.parse(local));
              localStorage.removeItem(prefix + d.id);
              D(load());
              await refresh();
            }
          }
          Status("尚未同步，已保存到本机");
          return;
        }
      }
      Status("已同步到云端");
    };
    inFlight.current = request().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }
  useEffect(() => {
    if (!sync) return;
    Status("等待同步…");
    const task = () => {
      void pushCloud();
    };
    const timer = setTimeout(task, 850);
    const retry = setInterval(task, 12000);
    const hide = () => {
      if (document.hidden) task();
    };
    window.addEventListener("online", task);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer);
      clearInterval(retry);
      window.removeEventListener("online", task);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [drafts, sync]);
  async function discard(d: Draft) {
    if (!confirm("删除这份草稿？已同步的版本也会删除。")) return;
    await inFlight.current;
    const m = meta(d.id);
    if (m.revision && m.text) {
      if (!sync) return say("这是已同步草稿，请先开启同步。");
      try {
        const r = await api("draft", {
          actor: u.id,
          id: d.id,
          revision: m.revision,
          value: null,
        });
        remember(d.id, r.revision, "");
      } catch {
        return say("没有删除，请联网并刷新后检查最新版本");
      }
    }
    remove(d.id);
  }
  const cloud = (
    <div className="cloud">
      <label>
        <input
          type="checkbox"
          checked={sync}
          onChange={(e) => {
            if (
              e.target.checked &&
              !confirm(
                "将此浏览器中该账号的草稿同步到服务器？仅本人账号可见，服务器管理员能访问数据库。请只在私人设备上开启。",
              )
            )
              return;
            localStorage.setItem(cloudPref, e.target.checked ? "yes" : "no");
            Sy(e.target.checked);
          }}
        />{" "}
        同步我的草稿
      </label>
      <span>{sync ? saving : "仅存本机"}</span>
    </div>
  );
  const mine = (l: Letter) => l.author === u.id;
  const fresh = letters.filter((l) => !mine(l) && !l.seen);
  const notices = state.notices ?? [];
  const lastNotice = useRef(notices[0]?.seq ?? 0);
  const latest = notices[0];
  const here = notices.find((n) => n.lid === id);
  useEffect(() => {
    document.title =
      (notices.length ? "(" + notices.length + ") " : "") +
      "Epistola · 私人书信";
    if (latest && latest.seq > lastNotice.current) {
      say(noticeName[latest.kind] + "，可在提醒中查看");
      lastNotice.current = latest.seq;
    }
    return () => {
      document.title = "Epistola · 私人书信";
    };
  }, [latest?.seq, notices.length]);
  useEffect(() => {
    if (tab === "read" && here)
      void act("dismiss", { lid: id, through: here.seq });
  }, [page, here?.seq]);
  const due = letters.filter((l) => l.alarm < 0);
  const current = letters.find((l) => l.id === id);
  useEffect(() => {
    if (tab !== "read" || !current || mine(current)) return;
    const mark = () => {
      if (!document.hidden) void act("open", { id });
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    window.addEventListener("online", mark);
    return () => {
      document.removeEventListener("visibilitychange", mark);
      window.removeEventListener("online", mark);
    };
  }, [page, current?.id]);
  function write(parent = "") {
    const d = {
      id: crypto.randomUUID(),
      parent,
      created: Date.now(),
      title: parent
        ? (
            "回信 · " +
            letters.find((l) => l.id === parent)?.title.replace(/^回信 · /, "")
          ).slice(0, 100)
        : "",
      body: "",
      stamp: 0,
      pen: u.name,
    };
    try {
      localStorage.setItem(prefix + d.id, JSON.stringify(d));
      D(load());
      go("write/" + d.id);
    } catch {
      say("无法保存草稿，请开启浏览器本地存储");
    }
  }
  function remove(i: string) {
    localStorage.removeItem(prefix + i);
    localStorage.removeItem(cloudPref + i);
    D(load());
  }
  const back = (to = "desk", label = "回到书桌") => (
    <button className="back" onClick={() => go(to)}>
      <ArrowLeft />
      {label}
    </button>
  );
  const star = (l: Letter) => (
    <button
      className={"icon " + (l.star ? "gold" : "")}
      aria-label={l.star ? "取消收藏" : "收藏信件"}
      title={l.star ? "取消收藏" : "收藏信件"}
      onClick={() => act("mark", { id: l.id, star: !l.star })}
    >
      <Star fill={l.star ? "currentColor" : "none"} />
    </button>
  );
  function row(l: Letter) {
    const pending = !mine(l) && !l.seen;
    return (
      <div className="row" key={l.id}>
        <a href={"#read/" + l.id}>
          <Postage n={l.stamp} />
          <div className="subject">
            <b>
              {pending && <i className="dot" />}
              {l.title}
            </b>
            <span>
              {mine(l) && (
                <span className="receiptMini">
                  {l.receipt ? "已回执" : l.seen ? "已拆阅" : "已送达"} ·{" "}
                </span>
              )}
              {mine(l) ? "寄给 " + partner : "来自 " + l.pen} <em>·</em>{" "}
              {date(l.created)}
            </span>
          </div>
          <span className={"status " + (pending ? "red" : "")}>
            {pending ? (
              <>
                <Mail />
                未拆封
              </>
            ) : l.receipt ? (
              <>
                <Stamp />
                {mine(l) ? "已回执" : "已盖章"}
              </>
            ) : mine(l) && !l.seen ? (
              <>
                <Send />
                已送达
              </>
            ) : (
              <>
                <MailOpen />
                已拆阅
              </>
            )}
          </span>
        </a>
        {star(l)}
      </div>
    );
  }
  const visible = letters.filter(
    (l) =>
      ({
        全部: true,
        来信: !mine(l),
        寄出: mine(l),
        收藏: !!l.star,
        书签: !!l.alarm,
        未拆: !mine(l) && !l.seen,
      })[filter] &&
      [l.title, l.pen, l.body]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const draft = drafts.find((d) => d.id === id);
  return (
    <>
      <header>
        <div className="bar">
          <Brand />
          <nav>
            {[
              ["desk", "书桌", BookOpen],
              ["box", "信匣", Mail],
              ["draft", "草稿", ScrollText],
            ].map(([path, label, Icon]) => (
              <a
                key={String(path)}
                className={
                  path === tab || (path === "box" && tab === "read")
                    ? "active"
                    : ""
                }
                href={"#" + path}
                onClick={() => {
                  Q("");
                  F("全部");
                }}
              >
                <Icon />
                {String(label)}
                {path === "draft" && drafts.length > 0 && (
                  <sup>{drafts.length}</sup>
                )}
              </a>
            ))}
          </nav>
          <div className="actions">
            <a
              className="icon bell"
              title="提醒"
              href="#notices"
              aria-label="提醒"
            >
              <Bell />
              {!!notices.length && (
                <sup>{notices.length > 99 ? "99+" : notices.length}</sup>
              )}
            </a>
            <a
              className="icon"
              title="个人设置"
              aria-label="个人设置"
              href="#settings"
            >
              <Settings />
            </a>
            <button className="primary" onClick={() => write()}>
              <Feather />
              写信
            </button>
          </div>
        </div>
      </header>
      <main key={tab}>
        {tab === "samples" ? (
          <Atelier />
        ) : tab === "friend" ? (
          <div className="sheet">
            {back()}
            <FriendCard state={state} full />
            <button className="primary" onClick={() => write()}>
              <Feather />
              写封信
            </button>
          </div>
        ) : tab === "notices" ? (
          <div className="sheet">
            <div className="heading">
              <h2>提醒</h2>
              <small>NOTICES</small>
              <a href="#settings">
                通知设置 <Settings />
              </a>
            </div>
            {latest ? (
              <>
                <div className="toolbar">
                  <span>只有你能看到这些提醒</span>
                  <button
                    onClick={() =>
                      act(
                        "dismiss",
                        { through: latest.seq },
                        "已清空提醒，信件和书签仍保留",
                      )
                    }
                  >
                    清空提醒
                  </button>
                </div>
                {notices.map((n) => (
                  <a
                    className="thread notice"
                    key={n.seq}
                    href={"#read/" + n.lid}
                  >
                    <div>
                      <span className="muted">
                        {noticeName[n.kind]} · {when(n.created)}
                      </span>
                      <h3>
                        {letters.find((l) => l.id === n.lid)?.title ?? "无题"}
                      </h3>
                    </div>
                    <ChevronRight />
                  </a>
                ))}
              </>
            ) : (
              <p className="empty">
                没有新提醒。新信、回执和到期书签会出现在这里。
              </p>
            )}
            <p className="muted">
              打开对应信件会移除这条提醒。清空提醒不会拆信或寄出回执。
            </p>
          </div>
        ) : tab === "desk" ? (
          <>
            <section
              className={"hero " + (stock(fresh[0]) >= 0 ? "hasCover" : "")}
              onClick={(e) => {
                if (
                  fresh.length &&
                  !(e.target as HTMLElement).closest("button")
                )
                  go("read/" + fresh[0].id);
              }}
              data-new={!!fresh.length}
            >
              {stock(fresh[0]) >= 0 && <Cover n={stock(fresh[0])} />}
              <div>
                <small>
                  <i />
                  {fresh.length ? "NEW LETTER" : "PRIVATE CORRESPONDENCE"}
                </small>
                <h1>
                  {fresh.length > 1
                    ? "有 " + fresh.length + " 封新来信"
                    : fresh.length
                      ? "有一封新来信"
                      : "来日方长"}
                </h1>
                <p>
                  {fresh.length ? (
                    <>
                      <span>{fresh[0].pen}</span> 寄来 <em>·</em>{" "}
                      {date(fresh[0].created)}
                    </>
                  ) : letters.length ? (
                    "桌上很安静，翻一翻从前的信吧。"
                  ) : (
                    "第一封信，写给 " + partner + "。"
                  )}
                </p>
                <button
                  className="primary"
                  onClick={() =>
                    fresh.length
                      ? go("read/" + fresh[0].id)
                      : letters.length
                        ? go("box")
                        : write()
                  }
                >
                  {fresh.length ? (
                    <>
                      <MailOpen />
                      拆阅来信
                    </>
                  ) : letters.length ? (
                    <>
                      <BookMarked />
                      翻阅信匣
                    </>
                  ) : (
                    <>
                      <Feather />
                      提笔写信
                    </>
                  )}
                  <ArrowRight />
                </button>
              </div>
            </section>
            <FriendCard state={state} />
            {due.map((l) => (
              <a key={l.id} className="thread" href={"#read/" + l.id}>
                <Bell />
                书签提醒 · {l.title}
                <ChevronRight />
              </a>
            ))}
            {fresh.length > 0 && (
              <p className="muted">
                拆开来信后，寄信人会看到「已拆阅」。盖章回执可选。
              </p>
            )}
            <div className="heading">
              <h2>最近往来</h2>
              <small>CORRESPONDENCE</small>
              <a href="#box">
                全部信件 <ArrowRight />
              </a>
            </div>
            {letters.slice(0, 4).map(row)}
            {!letters.length && (
              <p className="empty">寄出的信和收到的回信都会留在这里。</p>
            )}
          </>
        ) : tab === "box" ? (
          <>
            <div className="heading">
              <h2>信匣</h2>
              <small>ARCHIVE</small>
              <span>{visible.length} 封</span>
            </div>
            <div className="filters">
              {["全部", "来信", "寄出", "未拆", "收藏", "书签"].map((x) => (
                <button
                  key={x}
                  className={x === filter ? "selected" : ""}
                  onClick={() => F(x)}
                >
                  {x}
                </button>
              ))}
              <label>
                <Search />
                <input
                  aria-label="搜索信件"
                  placeholder="搜索标题、署名或正文"
                  value={q}
                  onChange={(e) => Q(e.target.value)}
                />
              </label>
            </div>
            {visible.map(row)}
            {!visible.length && <p className="empty">这里还没有信件。</p>}
          </>
        ) : tab === "draft" ? (
          <>
            <div className="heading">
              <h2>草稿</h2>
              <small>DRAFTS</small>
            </div>
            <p className="muted">
              开启后可在其他设备用同一账号继续写。请等到显示已同步再换设备。关闭同步不会删除已有副本。
            </p>
            {cloud}
            {drafts.map((d) => (
              <div className="row" key={d.id}>
                <a href={"#write/" + d.id}>
                  <Postage n={d.stamp} />
                  <div className="subject">
                    <b>{d.title || "未命名草稿"}</b>
                    <span>
                      {when(d.created)} · {d.body.length} 字
                    </span>
                  </div>
                </a>
                <button
                  className="icon"
                  aria-label="删除草稿"
                  onClick={() => discard(d)}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            {!drafts.length && <p className="empty">还没有未写完的信。</p>}
          </>
        ) : tab === "write" && draft ? (
          <Editor
            key={id}
            cloud={cloud}
            {...{ draft, partner, say }}
            act={async (action, body, msg) => {
              if (action !== "send") return act(action, body, msg);
              await inFlight.current;
              if (sync) await pushCloud();
              if (!localStorage.getItem(prefix + id)) return false;
              const m = meta(id);
              if (sync && m.text !== JSON.stringify(body)) {
                say("草稿未同步，请稍后重试");
                return false;
              }
              return act(action, { ...body, revision: m.revision }, msg);
            }}
            parent={letters.find((l) => l.id === draft.parent)}
            save={(d, prev) => {
              if (d) {
                if (
                  prev &&
                  JSON.stringify(prev) !== localStorage.getItem(prefix + d.id)
                ) {
                  const fork = { ...d, id: crypto.randomUUID() };
                  localStorage.setItem(prefix + fork.id, JSON.stringify(fork));
                  D(load());
                  go("write/" + fork.id);
                  say("另一窗口改过这封信，已另存为新草稿");
                  return;
                }
                localStorage.setItem(prefix + d.id, JSON.stringify(d));
                D(load());
              } else remove(id);
            }}
          />
        ) : tab === "read" && current ? (
          <Reader
            key={id}
            {...{ state, act, page, say, large, night }}
            l={current}
            controls={
              <>
                {back("box", "回信匣")}
                <div className="actions">
                  <button aria-label="调整字号" onClick={() => L(!large)}>
                    Aa{large ? "−" : "+"}
                  </button>
                  <button aria-label="切换夜间阅读" onClick={() => N(!night)}>
                    {night ? <Sun /> : <Moon />}
                  </button>
                  {star(current)}
                </div>
              </>
            }
            reply={() => write(id)}
          />
        ) : tab === "settings" ? (
          <Preferences
            {...{ state, act, page, say, night }}
            toggle={() => N(!night)}
          />
        ) : (
          <>
            {back()}
            <p>这里没有找到这封信，请返回书桌。</p>
          </>
        )}
      </main>
      <footer>
        <span>❦</span> Epistola{" "}
        {demo && (
          <button
            onClick={async () => {
              if (await act("login", { uid: 3 - u.id })) go("desk");
            }}
          >
            演示 · 切换为{partner}
          </button>
        )}
      </footer>
    </>
  );
}

function Editor({
  cloud,
  draft,
  partner,
  parent,
  save,
  act,
  say,
}: {
  draft: Draft;
  cloud: React.ReactNode;
  partner: string;
  parent?: Letter;
  save: (d?: Draft, prev?: Draft) => void;
  act: Props["act"];
  say: Props["say"];
}) {
  const [d, D] = useState(draft),
    [preview, V] = useState(false),
    [busy, B] = useState(false),
    [saved, S] = useState(true);
  useEffect(() => {
    D(draft);
  }, [draft]);
  function edit(v: Partial<Draft>) {
    const next = { ...d, ...v, created: Date.now() };
    D(next);
    try {
      save(next, d);
      S(true);
    } catch {
      S(false);
    }
  }
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (!saved) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);
  return (
    <>
      <div className="toolbar">
        <a href="#draft">
          <ArrowLeft />
          草稿
        </a>
        <span className={saved ? "muted" : "red"}>
          {saved ? "已存于本机" : "保存失败，请先复制原文"} · {d.body.length} 字
        </span>
      </div>
      {cloud}
      <div className={parent ? "split" : ""}>
        {parent && (
          <details className="original" open={innerWidth > 820}>
            <summary>对照原信 · {parent.title}</summary>
            <article>{parent.body}</article>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const selected = window.getSelection()?.toString().trim();
                if (!selected || !parent.body.includes(selected))
                  return say("先在原信中选中一段文字");
                edit({
                  body: (d.body + "\n「" + selected + "」\n").slice(0, 50000),
                });
              }}
            >
              引用选段
            </button>
          </details>
        )}
        <div className="sheet">
          {!preview && <Stationery d={d} edit={edit} />}
          {preview && stock(d) >= 0 && <Cover n={stock(d)} />}
          {preview && d.music && (
            <Music preview track={d.music} key={d.music} />
          )}
          <Sheet letter={d}>
            {" "}
            <div className="topline">
              <span>
                致 {partner}
                <br />
                {date(Date.now())}
              </span>
              <Postage n={d.stamp} />
            </div>
            {preview ? (
              <>
                <div className="proof">封缄前校阅 · {names[d.stamp]}笺</div>
                <h2>{d.title || "无题"}</h2>
                <article>{d.body}</article>
                <p className="pen">{d.pen}</p>
              </>
            ) : (
              <>
                <input
                  className="title"
                  aria-label="信件标题"
                  placeholder="标题（选填）"
                  value={d.title}
                  maxLength={100}
                  onChange={(e) => edit({ title: e.target.value })}
                />
                <textarea
                  ref={(el) => {
                    if (el) {
                      el.style.height = "auto";
                      el.style.height = el.scrollHeight + 2 + "px";
                    }
                  }}
                  aria-label="信件正文"
                  maxLength={50000}
                  value={d.body}
                  placeholder="展信佳，"
                  onChange={(e) => edit({ body: e.target.value })}
                />
                <label className="pen">
                  落款{" "}
                  <input
                    aria-label="落款"
                    value={d.pen}
                    maxLength={24}
                    placeholder="写下名字或笔名"
                    onChange={(e) => edit({ pen: e.target.value })}
                  />
                </label>
              </>
            )}
          </Sheet>
          {!preview && (
            <div className="stationery">
              {names.map((s, n) => (
                <button
                  key={s}
                  aria-label={s}
                  aria-pressed={d.stamp === n}
                  onClick={() => edit({ stamp: n })}
                >
                  <Postage n={n} />
                  {s}
                </button>
              ))}
            </div>
          )}
          <div className="toolbar">
            <button
              onClick={() => (preview ? V(false) : go("draft"))}
              disabled={busy}
            >
              {preview ? "继续修改" : "稍后再写"}
            </button>
            {preview ? (
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  B(true);
                  if (await act("send", d, "信已寄出")) {
                    save();
                    go("desk");
                  } else B(false);
                }}
              >
                <Send />
                {busy ? "投递中…" : "确认寄出"}
              </button>
            ) : (
              <button
                className="primary"
                disabled={!d.body.trim() || !d.pen.trim() || !saved}
                onClick={() => {
                  V(true);
                  scrollTo(0, 0);
                }}
              >
                <Mail />
                装入信封
              </button>
            )}
          </div>
          {preview && (
            <p className="muted">
              寄出后不能撤回或修改。若网络中断，可用这份草稿重试。
            </p>
          )}
        </div>
      </div>
    </>
  );
}
function Reader({
  l,
  state,
  act,
  controls,
  reply,
  large,
  say,
}: Props & {
  l: Letter;
  controls: React.ReactNode;
  reply: () => void;
  large: boolean;
  night: boolean;
}) {
  const [stamp, A] = useState(false),
    [text, T] = useState("展信甚喜"),
    [show, H] = useState(false),
    [time, W] = useState("");
  const [plain, Plain] = useState(false);
  const mine = l.author === state.user.id,
    id = l.id;
  const related = state.letters.filter(
    (o) => o.id === l.parent || o.parent === id,
  );
  return (
    <div className="sheet unfolding">
      <div className="toolbar">{controls}</div>
      <div className="toolbar">
        <span>
          {mine
            ? l.receipt
              ? "已回执"
              : l.seen
                ? "对方已拆阅"
                : "已送达"
            : "已拆阅 · 盖章回执可选"}
        </span>
        <button onClick={() => Plain(!plain)}>
          {plain ? "原信样式" : "纯净阅读"}
        </button>
      </div>
      {l.music && <Music key={l.id} track={l.music} />}
      <Sheet
        letter={plain ? { ...l, paper: "blank", face: "song", ruled: 0 } : l}
      >
        {" "}
        <div className="topline">
          <span>
            {mine ? "寄给 " + state.partner : "来自 " + l.pen}
            <br />
            {date(l.created)}
          </span>
          <Postage n={l.stamp} />
        </div>
        <h2>{l.title}</h2>
        <article className={large ? "large" : ""}>{l.body}</article>
        <p className="pen">{l.pen}</p>
        {l.receipt && <div className="seal">{l.receipt}</div>}
      </Sheet>
      <div className="tools">
        <button onClick={() => H(!show)}>
          <Bookmark fill={l.alarm ? "currentColor" : "none"} />
          {l.alarm < 0 ? "提醒到期" : l.alarm ? "已夹书签" : "夹书签"}
        </button>
        {!mine && !l.receipt && (
          <button onClick={() => A(!stamp)}>
            <Stamp />
            盖回执
          </button>
        )}
        <button className="primary" onClick={reply}>
          <Reply />
          {mine ? "续写" : "写回信"}
        </button>
      </div>
      {stamp && !l.receipt && (
        <div className="panel">
          <h3>给对方一枚回执</h3>
          <p>拆阅状态已经自动更新。还想给对方留句话吗？回执只能寄一次。</p>
          <div className="tools">
            {["展信甚喜", "收到啦", "我认真看完了", "容我慢慢作答"].map((s) => (
              <button key={s} onClick={() => T(s)}>
                {s}
              </button>
            ))}
          </div>
          <input
            aria-label="回执内容"
            value={text}
            maxLength={40}
            onChange={(e) => T(e.target.value)}
          />
          <button
            disabled={!text.trim()}
            className="primary"
            onClick={() => act("receipt", { id, text }, "回执已寄出")}
          >
            寄出回执
          </button>
        </div>
      )}
      {show && (
        <div className="panel">
          <h3>只提醒自己</h3>
          <p>
            {l.alarm ? when(Math.abs(l.alarm)) : "选择一个时间"} ·{" "}
            {state.user.notify === "off"
              ? "通知未开启，到时仅在站内查看。"
              : "到时会通过选定的渠道提醒你。"}
          </p>
          <input
            aria-label="提醒时间"
            type="datetime-local"
            value={time}
            onChange={(e) => W(e.target.value)}
          />
          <button
            className="primary"
            onClick={async () => {
              const alarm = new Date(time).getTime();
              if (!(alarm > Date.now())) return say("请选择未来的时间");
              if (await act("mark", { id, alarm }, "书签已夹好")) H(false);
            }}
          >
            保存书签
          </button>
          {!!l.alarm && (
            <button onClick={() => act("mark", { id, alarm: 0 }, "已移除书签")}>
              移除
            </button>
          )}
        </div>
      )}
      {related.length > 0 && (
        <>
          <h3>相关书信</h3>
          {related.map((o) => (
            <a className="thread" key={o.id} href={"#read/" + o.id}>
              {o.id === l.parent ? "原信" : "后续"} · {o.title}
              <ChevronRight />
            </a>
          ))}
        </>
      )}
    </div>
  );
}
function Preferences({
  say,
  state,
  act,
  night,
  toggle,
}: Props & { night: boolean; toggle: () => void }) {
  const { user: u, demo } = state;
  const [v, V] = useState(u);
  function download(json: boolean) {
    const txt = json
      ? JSON.stringify(state.letters, null, 2)
      : state.letters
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
        <button onClick={toggle}>
          {night ? <Sun /> : <Moon />}
          {night ? "日间" : "夜间"}阅读
        </button>
        <p>导出已寄出和收到的信件，不含草稿。文件为明文，请妥善保存。</p>
        <div className="tools">
          <button onClick={() => download(false)}>
            <Download />
            导出文集 TXT
          </button>
          <button onClick={() => download(true)}>
            <Download />
            导出 JSON
          </button>
        </div>
      </div>
      <div className="panel">
        <h3>桌面入口</h3>
        <p>
          用手机系统浏览器打开本站，在菜单中选择「添加至桌面」或「添加到主屏幕」。微信内请先选择在浏览器打开。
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
createRoot(document.getElementById("root")!).render(<App />);
const papers = [
  ["classic", "象牙笺"],
  ["lake", "松间"],
  ["rose", "山茶"],
  ["night", "月蓝"],
  ["honey", "旧金"],
  ["blank", "素白"],
];
function Stationery({
  d,
  edit,
}: {
  d: Draft;
  edit: (x: Partial<Draft>) => void;
}) {
  return (
    <details className="choose" open>
      <summary>
        信纸、字体与配乐　·　{samples[stock(d)]?.title}
        {papers.find((p) => p[0] === (d.paper || "classic"))?.[1]}{" "}
        {d.music ? " ♫" : ""}
      </summary>
      <div className="stockList">
        {samples.map((item, i) => (
          <button
            key={item.id}
            aria-pressed={stock(d) === i}
            onClick={() => edit({ paper: item.id })}
          >
            <Thumb n={i} />
            {item.title}
          </button>
        ))}
      </div>
      <div className="swatches">
        {papers.map(([k, n]) => (
          <button
            key={k}
            className={"page-" + k}
            aria-pressed={(d.paper || "classic") === k}
            onClick={() => edit({ paper: k, ruled: k === "blank" ? 0 : 1 })}
          >
            {n}
          </button>
        ))}
      </div>

      <div className="swatches">
        {faces.map(([v, label]) => (
          <button
            key={v}
            aria-pressed={(d.face || "song") === v}
            onClick={() => edit({ face: v })}
          >
            {label}
          </button>
        ))}
        <button
          aria-pressed={d.ruled !== 0 && d.paper !== "blank"}
          onClick={() =>
            edit({
              paper: d.paper === "blank" ? "classic" : d.paper,
              ruled: d.paper === "blank" || d.ruled === 0 ? 1 : 0,
            })
          }
        >
          横线
        </button>
      </div>
      <label>
        随信音乐
        <select
          aria-label="随信音乐"
          value={d.music || ""}
          onChange={(e) => edit({ music: e.target.value })}
        >
          <option value="">不附音乐</option>
          {Object.entries(music).map(([v, label]) => (
            <option value={v} key={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {d.music && <Music track={d.music} key={d.music} preview />}
    </details>
  );
}
function Music({
  preview = false,
  track,
}: {
  preview?: boolean;
  track: string;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, P] = useState(false),
    [muted, M] = useState(localStorage.epSilence === "1"),
    [blocked, B] = useState(false);
  function play() {
    player.current?.play().catch(() => B(true));
  }
  useEffect(() => {
    const a = player.current!;
    a.volume = 0.45;
    if (!preview && localStorage.epSilence !== "1") play();
    return () => {
      a.pause();
      a.removeAttribute("src");
      a.load();
    };
  }, []);
  return (
    <div className="melody">
      <audio
        ref={player}
        src={"/" + track + ".mp3"}
        loop
        muted={muted}
        preload="none"
        onPlay={() => {
          P(true);
          B(false);
        }}
        onPause={() => P(false)}
      />
      <span className={"vinyl " + (playing ? "turning" : "")} />
      <div>
        <b>{music[track]}</b>
        <small>
          {blocked
            ? "轻点播放，边听边读"
            : track === "shore"
              ? "EP​ISTOLA · 01:20"
              : "EPISTOLA · 01:10"}
        </small>
      </div>
      <button
        onClick={() => {
          if (playing) player.current?.pause();
          else {
            M(false);
            play();
          }
        }}
      >
        {playing ? "暂停" : "播放"}
      </button>
      {!preview && (
        <button
          onClick={() => {
            localStorage.epSilence = muted ? "0" : "1";
            M(!muted);
            if (muted) play();
          }}
        >
          {muted ? "开声" : "静音"}
        </button>
      )}
    </div>
  );
}
function Portrait({ p, name }: { p: Profile; name: string }) {
  return p.avatar ? (
    <img alt="头像" className="portrait" src={p.avatar} />
  ) : (
    <span className="portrait">{Array.from(name)[0]}</span>
  );
}
function FriendCard({ state, full = false }: { state: State; full?: boolean }) {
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
        <p>{p.mood || p.signature || "窗边留着一盏灯。"}</p>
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
          {recent.map(([k, n]) =>
            p[k] ? (
              <div key={k}>
                <dt>{n}</dt>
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
function ProfileEdit({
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
      if (
        file.size > 12582912 ||
        !["image/png", "image/jpeg", "image/webp"].includes(file.type)
      )
        throw Error();
      const im = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 192;
      const w = Math.min(im.width, im.height);
      canvas
        .getContext("2d")!
        .drawImage(
          im,
          (im.width - w) / 2,
          (im.height - w) / 2,
          w,
          w,
          0,
          0,
          192,
          192,
        );
      im.close();
      V((prev) => ({ ...prev, avatar: canvas.toDataURL("image/jpeg", 0.82) }));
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

const music: Record<string, string> = {
  shore: "湖岸慢笺",
  meadow: "晨光牧野",
  stroll: "午后杂货铺",
  porch: "暮色小径",
};
const faces = [
  ["song", "原版宋体"],
  ["pen", "龙藏手书"],
  ["brush", "马善政毛笔"],
];
const samples = [
  { id: "olea", title: "橄榄手札", latin: "Olea" },
  { id: "camellia", title: "山茶花笺", latin: "Camellia" },
  { id: "marina", title: "远海来信", latin: "Marina" },
  { id: "nocturne", title: "星夜观测", latin: "Nocturne" },
  { id: "wisteria", title: "紫藤庭院", latin: "Wisteria" },
  { id: "alpine", title: "雪松木屋", latin: "Alpine" },
];
function stock(d?: Draft) {
  return samples.findIndex((s) => s.id === d?.paper);
}
function Thumb({ n }: { n: number }) {
  return (
    <img alt="" className="mini" src={"data:image/webp;base64," + thumbs[n]} />
  );
}
function Cover({ n }: { n: number }) {
  return (
    <img
      alt={samples[n].title + "信封"}
      className="envelope"
      src={"/post-v1/" + n + "-cover.webp"}
    />
  );
}
function Sheet({
  letter: d,
  children,
}: {
  letter: Draft;
  children: React.ReactNode;
}) {
  const n = stock(d);
  return n < 0 ? (
    <div
      className={
        "paper tone" +
        d.stamp +
        " page-" +
        (d.paper || "classic") +
        " hand-" +
        (d.face || "song") +
        (d.ruled === 0 ? " unlined" : "")
      }
    >
      {children}
    </div>
  ) : (
    <div className={"worktop studio" + n}>
      <Folio n={n} face={d.face || "song"} lines={d.ruled !== 0}>
        {children}
      </Folio>
    </div>
  );
}
function Folio({
  n,
  face,
  lines,
  children,
}: {
  n: number;
  face: string;
  lines: boolean;
  children: React.ReactNode;
}) {
  const w = [485, 488, 487, 486, 489, 487][n],
    h = n < 3 ? 680 : 687;
  const url = "/post-v1/" + n + "-sheet.webp";
  const part = (y: number, height: number) => (
    <svg viewBox={[0, y, w, height].join(" ")} aria-hidden="true">
      <image href={url} width={w} height={h} />
    </svg>
  );
  return (
    <div className={"specimen hand-" + face + (lines ? " lined" : "")}>
      {part(0, 288)}
      <div className="fabric">
        <svg className="fiber" width="100%" height="100%" aria-hidden="true">
          <defs>
            <pattern
              id="fibre"
              patternUnits="userSpaceOnUse"
              width="100%"
              height="60"
            >
              <svg
                width="100%"
                height="60"
                viewBox={[0, 297, w, 60].join(" ")}
                preserveAspectRatio="none"
              >
                <image href={url} width={w} height={h} />
              </svg>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#fibre)" />
        </svg>
        <div className="ink">{children}</div>
      </div>
      {part(390, h - 390)}
    </div>
  );
}
function Atelier() {
  const [n, N] = useState(0),
    [open, O] = useState(false),
    [lines, L] = useState(true),
    [long, G] = useState(false);
  const { title, latin } = samples[n];
  const [face, F] = useState("song");
  const body =
    "展信佳，\n\n下午去了一趟旧书店。翻开一本游记，里面掉出一张很薄的船票，背面写着一句话。\n\n「到岸的时候，记得回头看。」";
  const extra =
    "\n\n回来的路上，我特意绕到了河边。渡船已经收班，岸上只有两三个钓鱼的人。\n\n坐在长椅上等了一会儿，等到河对岸的灯一盏一盏亮起来，水面上便有了另一座城市。\n\n我想，那个人回头时看到的，或许也是这一幕。";
  return (
    <div className="atelier">
      <div className="heading">
        <h2>信笺样本</h2>
        <small>PAPETERIE</small>
        <a href="#settings">返回设置</a>
      </div>
      <p className="muted">仅供试阅 · 不会改动已有信件和默认信纸</p>
      <div className="stockList">
        {samples.map((s, i) => (
          <button key={s.title} aria-pressed={n === i} onClick={() => N(i)}>
            <Thumb n={i} />
            {s.title}
          </button>
        ))}
      </div>
      <div className="swatches">
        {faces.map(([v, title]) => (
          <button key={v} aria-pressed={face === v} onClick={() => F(v)}>
            {title}
          </button>
        ))}
      </div>
      <section className={"studio studio" + n}>
        <div className="bench">
          <button onClick={() => O(!open)}>
            {open ? "放回信封" : "拆开信封"}
          </button>
          {open && (
            <>
              <button aria-pressed={lines} onClick={() => L(!lines)}>
                {lines ? "去横线" : "加横线"}
              </button>
              <button onClick={() => G(!long)}>
                {long ? "看短信" : "看长信"}
              </button>
            </>
          )}
        </div>
        <div className="worktop" key={String(n) + open}>
          {!open ? (
            <button
              className="sealed"
              onClick={() => O(true)}
              aria-label={"打开" + title}
            >
              <Cover n={n} />
            </button>
          ) : (
            <Folio n={n} face={face} lines={lines}>
              <span>冬日 · 十二月</span>
              <article>{body + (long ? extra : "")}</article>
              <p>
                顺颂时祺
                <br />
                远舟
              </p>
            </Folio>
          )}
          <div className="caption">
            {latin}　·　{title}
          </div>
        </div>
      </section>
    </div>
  );
}

