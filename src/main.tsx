import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookMarked,
  BookOpen,
  ChevronRight,
  Clock,
  Feather,
  Mail,
  MailOpen,
  Moon,
  Quote,
  ScrollText,
  Search,
  Send,
  Settings,
  Stamp,
  Star,
  Sun,
  Trash2,
} from "lucide-react";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "./style.css";
import "./paper.css";
import { api, fetchLetters, fetchState, resetStateCache } from "./api";
import {
  date,
  dateTimeShort,
  go,
  noticeName,
  route,
  when,
  type Draft,
  type DraftPhoto,
  type Letter,
  type LoggedInState,
  type Props,
  type State,
} from "./types";
import { Login } from "./components/Auth";
import { Atelier } from "./components/Atelier";
import { Book } from "./components/Book";
import { Brand, Postage } from "./components/Brand";
import { Editor } from "./components/Editor";
import { Excerpts } from "./components/Excerpts";
import { FriendCard } from "./components/Profile";
import { Reader } from "./components/Reader";
import { Preferences } from "./components/Settings";
import { Cover, stock } from "./components/Stationery";

const LAST_USER_KEY = "ep:lastUser";

type LastUser = {
  id: number;
  name: string;
  partner: string;
  demo: boolean;
};

function readLastUser(): LastUser | null {
  try {
    const raw = localStorage.getItem(LAST_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.id === "number" && typeof parsed?.name === "string")
      return parsed as LastUser;
  } catch {}
  return null;
}

function makeOfflineState(u: LastUser): LoggedInState {
  const emptyProfile = {
    avatar: "",
    signature: "",
    bio: "",
    mood: "",
    share: 0,
    online: null,
  };
  return {
    demo: u.demo,
    user: { id: u.id, name: u.name, notify: "off", receipts: 0 },
    partner: u.partner || "对方",
    profile: emptyProfile,
    friend: emptyProfile,
    letters: [],
    excerpts: [],
    notices: [],
    channels: ["off"],
    failed: 0,
  };
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ""));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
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

  async function refresh(auto = false, force = false) {
    const n = ++seq.current;
    try {
      const s = await fetchState(!force);
      if (n !== seq.current) return;
      if (s === null) {
        O(false);
        return;
      }
      if (s.demo && !s.user && auto) {
        await api("login", { uid: 1 });
        return refresh(false, true);
      }
      if (s.user) {
        try {
          localStorage.setItem(
            LAST_USER_KEY,
            JSON.stringify({
              id: s.user.id,
              name: s.user.name,
              partner: s.partner,
              demo: s.demo,
            }),
          );
        } catch {}
      } else {
        localStorage.removeItem(LAST_USER_KEY);
      }
      set((prev) => {
        if (!prev?.letters || !s.letters) return s;
        // Preserve already-hydrated bodies for older letters across polls
        const loaded = new Map(
          prev.letters.filter((l) => l.bodyLoaded).map((l) => [l.id, l.body]),
        );
        return {
          ...s,
          letters: s.letters.map((l) =>
            l.bodyLoaded === false && loaded.has(l.id)
              ? { ...l, body: loaded.get(l.id)!, bodyLoaded: true }
              : l,
          ),
        };
      });
      O(false);
    } catch {
      O(true);
    }
  }

  function hydrateLetter(full: Letter) {
    set((prev) =>
      prev
        ? {
            ...prev,
            letters: prev.letters.map((item) =>
              item.id === full.id
                ? { ...item, ...full, bodyLoaded: true }
                : item,
            ),
          }
        : prev,
    );
  }

  useEffect(() => {
    void refresh(true, true);
    const hash = () => {
      P(route());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);
    const poll = () => {
      if (!document.hidden) void refresh();
    };
    const onOnline = () => void refresh(false, true);
    const int = setInterval(poll, 30000);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(int);
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);

  async function act(action: string, data: object, ok?: string) {
    try {
      if (action === "logout") localStorage.removeItem(LAST_USER_KEY);
      await api(action, { ...data, actor: state?.user?.id });
      resetStateCache();
      await refresh(false, true);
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

  const cachedUser = !state && offline ? readLastUser() : null;

  return (
    <>
      {offline && (
        <div className="warn">
          暂时连接不上书桌，未寄出的文字请保留在本机。
          <button onClick={() => void refresh(true, true)}>重连</button>
        </div>
      )}
      {!state ? (
        <div className="loading">
          <div className="offlineCard">
            <Brand />
            {offline && (
              <>
                <p className="muted">
                  当前处于离线状态。联网后可同步最新来信。
                </p>
                {cachedUser && (
                  <button
                    className="primary"
                    onClick={() => {
                      set(makeOfflineState(cachedUser));
                      go("draft");
                    }}
                  >
                    <ScrollText />
                    继续写本机草稿
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      ) : !state.user ? (
        <Login act={act} say={say} />
      ) : (
        <Desk
          refresh={() => refresh(false, true)}
          onHydrate={hydrateLetter}
          key={state.user.id}
          state={state as LoggedInState}
          {...{ page, say, act }}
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

function Desk({
  state,
  page,
  say,
  act,
  refresh,
  onHydrate,
}: Props & {
  refresh: () => Promise<void>;
  onHydrate: (l: Letter) => void;
}) {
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
    [searchIds, setSearchIds] = useState<Set<string> | null>(null),
    [filter, F] = useState("全部"),
    [night, N] = useState(localStorage.night === "true"),
    [large, L] = useState(localStorage.large === "true"),
    [highlight, setHighlight] = useState<{ lid: string; quote: string } | null>(
      null,
    );

  useEffect(() => {
    document.documentElement.classList.toggle("night", night);
    localStorage.night = night;
  }, [night]);
  useEffect(() => {
    localStorage.large = large;
  }, [large]);
  useEffect(() => {
    function syncStorage() {
      D(load());
    }
    window.addEventListener("storage", syncStorage);
    return () => window.removeEventListener("storage", syncStorage);
  }, []);

  // Server-backed search when searching across unloaded historical letters
  useEffect(() => {
    const trimmed = q.trim();
    const hasUnloaded = letters.some((l) => l.bodyLoaded === false);
    if (!trimmed || !hasUnloaded) {
      setSearchIds(null);
      return;
    }
    let alive = true;
    const t = window.setTimeout(() => {
      fetchLetters({ q: trimmed })
        .then((res) => {
          if (alive) setSearchIds(new Set(res.map((x) => x.id)));
        })
        .catch(() => {
          if (alive) setSearchIds(null);
        });
    }, 240);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, letters]);

  const cloudPref = "sync:" + prefix;
  const [sync, Sy] = useState(localStorage.getItem(cloudPref) === "yes");
  const [saving, Status] = useState("");
  const inFlight = useRef<Promise<void> | null>(null);
  const meta = (key: string) =>
    JSON.parse(
      localStorage.getItem(cloudPref + key) || '{"revision":0,"text":""}',
    ) as { revision: number; text: string };
  const remember = (did: string, revision: number, text: string) =>
    localStorage.setItem(cloudPref + did, JSON.stringify({ revision, text }));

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
        if (
          text === m.text ||
          (!d.body && !d.title && !d.photos?.length && !m.revision)
        )
          continue;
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

  async function cancelScheduleToDraft(letter: Letter) {
    // Re-fetch any attached photos as data URLs so cancelling never loses images
    const recoveredPhotos: DraftPhoto[] = [];
    for (const ph of letter.photos || []) {
      try {
        const res = await fetch("/api/photo/" + ph.id);
        if (res.ok) {
          const data = await blobToDataUrl(await res.blob());
          recoveredPhotos.push({ data, caption: ph.caption });
        }
      } catch {}
    }
    const ok = await act("cancel-schedule", { id: letter.id });
    if (!ok) return;
    const restored: Draft = {
      id: crypto.randomUUID(),
      title: letter.title === "无题" ? "" : letter.title,
      body: letter.body,
      pen: letter.pen,
      stamp: letter.stamp,
      parent: letter.parent,
      paper: letter.paper,
      music: letter.music,
      face: letter.face,
      ruled: letter.ruled,
      wax: letter.wax,
      deliverAt: letter.deliverAt,
      photos: recoveredPhotos.length ? recoveredPhotos : undefined,
      created: Date.now(),
    };
    try {
      localStorage.setItem(prefix + restored.id, JSON.stringify(restored));
      D(load());
      say("已取消定时投递，并退回草稿箱");
      go("write/" + restored.id);
    } catch {
      say("已取消定时投递，但本机草稿空间不足");
      go("draft");
    }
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

  function write(parent = "") {
    const d: Draft = {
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
        <a href={"#read/" + l.id} onClick={() => setHighlight(null)}>
          <Postage n={l.stamp} />
          <div className="subject">
            <b>
              {pending && <i className="dot" />}
              {l.title}
            </b>
            <span>
              {mine(l) && (
                <span className="receiptMini">
                  {l.pendingDelivery
                    ? "待投递"
                    : l.receipt
                      ? "已回执"
                      : l.seen
                        ? "已拆阅"
                        : "已送达"}{" "}
                  ·{" "}
                </span>
              )}
              {mine(l) ? "寄给 " + partner : "来自 " + l.pen} <em>·</em>{" "}
              {l.pendingDelivery
                ? "定时 " + dateTimeShort(l.deliverAt || l.created)
                : date(l.created)}
              {l.photos?.length ? " · " + l.photos.length + " 图" : ""}
            </span>
          </div>
          <span className={"status " + (pending ? "red" : "")}>
            {l.pendingDelivery ? (
              <>
                <Clock />
                待投递
              </>
            ) : pending ? (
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

  const visible = letters.filter((l) => {
    const matchFilter = {
      全部: true,
      来信: !mine(l),
      寄出: mine(l),
      收藏: !!l.star,
      书签: !!l.alarm,
      未拆: !mine(l) && !l.seen,
    }[filter];
    if (!matchFilter) return false;
    const trimmed = q.trim().toLowerCase();
    if (!trimmed) return true;
    if (searchIds) return searchIds.has(l.id);
    return [l.title, l.pen, l.body, l.snippet || ""]
      .join(" ")
      .toLowerCase()
      .includes(trimmed);
  });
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
                  path === tab ||
                  (path === "box" &&
                    (tab === "read" || tab === "excerpts" || tab === "book"))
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
        ) : tab === "excerpts" ? (
          <Excerpts
            state={state}
            act={act}
            onJump={(lid, quote) => {
              setHighlight({ lid, quote });
              go("read/" + lid);
            }}
          />
        ) : tab === "book" ? (
          <Book state={state} say={say} />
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
                {fresh[0].author === 0
                  ? "这是一封仅你可见的试投信。"
                  : "拆开信封后，寄信人会看到「已拆阅」。盖章回执可选。"}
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
              <div className="boxQuickLinks">
                <a href="#excerpts">
                  <Quote />
                  摘录本
                  {state.excerpts?.length
                    ? " (" + state.excerpts.length + ")"
                    : ""}
                </a>
                <a href="#book">
                  <BookOpen />
                  书信册
                </a>
                <span>{visible.length} 封</span>
              </div>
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
                      {d.photos?.length ? " · " + d.photos.length + " 图" : ""}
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
              if (
                sync &&
                m.text !== JSON.stringify(drafts.find((x) => x.id === id))
              ) {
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
            highlight={highlight?.lid === id ? highlight.quote : undefined}
            onHydrate={onHydrate}
            onCancelSchedule={cancelScheduleToDraft}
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

createRoot(document.getElementById("root")!).render(<App />);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
