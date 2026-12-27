import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  ChevronRight,
  Clock,
  Mail,
  MailOpen,
  Quote,
  Reply,
  Stamp,
  Undo2,
} from "lucide-react";
import { fetchLetter } from "../api";
import {
  date,
  dateTimeShort,
  faces,
  music as musicNames,
  papers,
  resolveWax,
  samples,
  waxSeals,
  when,
  type Letter,
  type Props,
} from "../types";
import { Postage } from "./Brand";
import { Music, type MusicHandle } from "./Music";
import { PhotoStrip } from "./Photos";
import {
  Cover,
  EnvelopeRitual,
  Sheet,
  stock,
  type UnsealPhase,
} from "./Stationery";
import { WaxSeal } from "./WaxSeal";

function renderBodyWithHighlight(body: string, highlight?: string) {
  if (!highlight) return body;
  const idx = body.indexOf(highlight);
  if (idx < 0) return body;
  return (
    <>
      {body.slice(0, idx)}
      <mark className="excerptMark">
        {body.slice(idx, idx + highlight.length)}
      </mark>
      {body.slice(idx + highlight.length)}
    </>
  );
}

export function Reader({
  l,
  state,
  act,
  controls,
  reply,
  large,
  say,
  highlight,
  onHydrate,
  onCancelSchedule,
}: Props & {
  l: Letter;
  controls: React.ReactNode;
  reply: () => void;
  large: boolean;
  night: boolean;
  highlight?: string;
  onHydrate: (full: Letter) => void;
  onCancelSchedule: (letter: Letter) => Promise<void>;
}) {
  const mine = l.author === state.user.id,
    id = l.id;
  const [phase, setPhase] = useState<UnsealPhase>(
    !mine && !l.seen ? "sealed" : "open",
  );
  const initialUnread = useRef(!mine && !l.seen);
  const [loadingBody, setLoadingBody] = useState(l.bodyLoaded === false);
  const [stamp, A] = useState(false),
    [text, T] = useState("展信甚喜"),
    [show, H] = useState(false),
    [time, W] = useState(""),
    [plain, Plain] = useState(false),
    [quoteOpen, setQuoteOpen] = useState(false),
    [quoteText, setQuoteText] = useState(""),
    [quoteNote, setQuoteNote] = useState(""),
    [cancelling, setCancelling] = useState(false);

  const musicRef = useRef<MusicHandle>(null);
  const timers = useRef<number[]>([]);
  const articleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    return () => {
      for (const t of timers.current) clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    if (l.bodyLoaded !== false) {
      setLoadingBody(false);
      return;
    }
    let alive = true;
    setLoadingBody(true);
    fetchLetter(id)
      .then((full) => {
        if (!alive) return;
        onHydrate(full);
        setLoadingBody(false);
      })
      .catch(() => {
        if (!alive) return;
        setLoadingBody(false);
        say("正文加载失败，请稍后重试");
      });
    return () => {
      alive = false;
    };
  }, [id, l.bodyLoaded]);

  useEffect(() => {
    if (phase !== "open" || !highlight || loadingBody) return;
    const el = articleRef.current?.querySelector("mark.excerptMark");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [phase, highlight, loadingBody]);

  useEffect(() => {
    if (phase === "sealed" || mine || l.seen) return;
    const mark = () => {
      if (!document.hidden) void act("open", { id });
    };
    document.addEventListener("visibilitychange", mark);
    window.addEventListener("online", mark);
    return () => {
      document.removeEventListener("visibilitychange", mark);
      window.removeEventListener("online", mark);
    };
  }, [phase, mine, l.seen, id]);

  function unseal() {
    if (phase !== "sealed") return;
    musicRef.current?.unlockAndPlay();
    if (!mine && !l.seen) void act("open", { id });
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) {
      setPhase("open");
      return;
    }
    setPhase("crack");
    timers.current.push(
      window.setTimeout(() => setPhase("flap"), 300),
      window.setTimeout(() => setPhase("slide"), 760),
      window.setTimeout(() => setPhase("open"), 1340),
    );
  }

  function openQuoteComposer() {
    const selected = window.getSelection()?.toString().trim() || "";
    if (selected && l.body.includes(selected)) {
      setQuoteText(selected.slice(0, 400));
    }
    setQuoteOpen((prev) => !prev || !!selected);
  }

  function replayEnvelope() {
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
    setPhase("sealed");
  }

  const related = state.letters.filter(
    (o) => o.id === l.parent || o.parent === id,
  );
  const letterExcerpts = (state.excerpts ?? []).filter((e) => e.lid === id);
  const isUnsealing = phase !== "sealed" && phase !== "open";
  const artIdx = stock(l);
  const waxId = resolveWax(l.paper, l.wax);
  const waxInfo = waxSeals.find((w) => w.id === waxId) ?? waxSeals[0];
  const paperName =
    artIdx >= 0
      ? samples[artIdx].title
      : papers.find((p) => p[0] === (l.paper || "classic"))?.[1] || "象牙笺";
  const faceName =
    faces.find((f) => f[0] === (l.face || "song"))?.[1] || "原版宋体";
  const charCount = l.bodyLength ?? l.body.length;
  const statusLabel =
    l.author === 0
      ? "私人试投 · 仅你可见"
      : l.pendingDelivery
        ? "待定时投递 · " + dateTimeShort(l.deliverAt || l.created)
        : mine
          ? l.receipt
            ? "已回执 · " + l.receipt
            : l.seen
              ? "对方已拆阅"
              : "已送达"
          : l.receipt
            ? "已盖回执 · " + l.receipt
            : "已拆阅 · 盖章回执可选";

  return (
    <div className={phase === "open" ? "deskWorkspace unfolding" : "sheet"}>
      <div className="toolbar readTopBar">{controls}</div>

      <div className={phase === "open" ? "readGrid" : "readSealedWrap"}>
        <aside
          className={phase === "open" ? "readSidebar" : "readSidebarSealed"}
        >
          {/* Persistent music host stays at index 0 so audio never resets across unseal */}
          <div className="readMusicSlot">
            {l.music && (
              <Music
                ref={musicRef}
                key={l.id}
                track={l.music}
                auto={phase === "open"}
                hidden={phase !== "open"}
              />
            )}
          </div>

          {phase === "open" && (
            <>
              {l.pendingDelivery && mine && (
                <div className="panel pendingBanner railOrderTop">
                  <div>
                    <strong>
                      <Clock /> 时光信在途中
                    </strong>
                    <p>
                      将于 {dateTimeShort(l.deliverAt || l.created)} 自动投递给{" "}
                      {state.partner}，送达前对方完全不可见。
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={async () => {
                      if (
                        !confirm(
                          "取消这封尚未送达的时光信，并将正文退回本机草稿箱？",
                        )
                      )
                        return;
                      setCancelling(true);
                      try {
                        await onCancelSchedule(l);
                      } finally {
                        setCancelling(false);
                      }
                    }}
                  >
                    <Undo2 />
                    {cancelling ? "正在退回…" : "取消投递并退回草稿"}
                  </button>
                </div>
              )}

              <section className="railShowcase">
                <button
                  type="button"
                  className="railEnvelopeStage"
                  onClick={replayEnvelope}
                  aria-label="重看信封"
                >
                  {artIdx >= 0 ? (
                    <Cover n={artIdx} />
                  ) : (
                    <div
                      className={"railMiniLinen page-" + (l.paper || "classic")}
                    >
                      <span className="railMiniFlap" />
                      <WaxSeal wax={waxId} size={42} />
                    </div>
                  )}
                  <span className="railReplayHint">
                    <Mail />
                    重看信封
                  </span>
                </button>

                <div className="railProvenance">
                  <div className="railTitleRow">
                    <div>
                      <small>{mine ? "寄出信笺" : "来信档案"}</small>
                      <h3>{l.title || "无题"}</h3>
                      <p>
                        {mine ? "寄给 " + state.partner : "来自 " + l.pen} ·{" "}
                        {date(l.created)}
                      </p>
                    </div>
                    <Postage n={l.stamp} />
                  </div>

                  <div className="railTags">
                    <span>{paperName}</span>
                    <span>{faceName}</span>
                    <span className="railWaxTag">
                      <WaxSeal wax={waxId} size={18} />
                      {waxInfo.label}
                    </span>
                    <span>约 {charCount} 字</span>
                    {l.photos && l.photos.length > 0 && (
                      <span>{l.photos.length} 张插图</span>
                    )}
                  </div>

                  <div className="railStatusBar">
                    <span>{statusLabel}</span>
                    <button type="button" onClick={() => Plain(!plain)}>
                      {plain ? "原信样式" : "纯净阅读"}
                    </button>
                  </div>
                </div>
              </section>

              <div className="railBottomGroup">
                <div className="tools readActions">
                  <button onClick={() => H(!show)}>
                    <Bookmark fill={l.alarm ? "currentColor" : "none"} />
                    {l.alarm < 0 ? "提醒到期" : l.alarm ? "已夹书签" : "夹书签"}
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={openQuoteComposer}
                  >
                    <Quote />
                    收摘录
                    {letterExcerpts.length > 0
                      ? " (" + letterExcerpts.length + ")"
                      : ""}
                  </button>
                  {!mine && !l.receipt && (
                    <button onClick={() => A(!stamp)}>
                      <Stamp />
                      盖回执
                    </button>
                  )}
                  {l.author !== 0 && !l.pendingDelivery && (
                    <button className="primary" onClick={reply}>
                      <Reply />
                      {mine ? "续写" : "写回信"}
                    </button>
                  )}
                </div>

                {quoteOpen && (
                  <div className="panel">
                    <h3>收入个人摘录本</h3>
                    <p>
                      在信中划选喜欢的句子再点「收摘录」会自动填入，也可以直接编辑。摘录仅你自己可见。
                    </p>
                    <textarea
                      aria-label="摘录内容"
                      className="excerptInput"
                      placeholder="写下或粘贴想留存的那一句话…"
                      maxLength={400}
                      value={quoteText}
                      onChange={(e) => setQuoteText(e.target.value)}
                    />
                    <input
                      aria-label="摘录随记"
                      placeholder="一句随记或当下心情（选填）"
                      maxLength={120}
                      value={quoteNote}
                      onChange={(e) => setQuoteNote(e.target.value)}
                    />
                    <div className="tools">
                      <button
                        type="button"
                        onClick={() => {
                          setQuoteOpen(false);
                          setQuoteText("");
                          setQuoteNote("");
                        }}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="primary"
                        disabled={quoteText.trim().length < 2}
                        onClick={async () => {
                          if (
                            await act(
                              "excerpt",
                              {
                                lid: id,
                                quote: quoteText.trim(),
                                note: quoteNote.trim(),
                              },
                              "已收入摘录本",
                            )
                          ) {
                            setQuoteOpen(false);
                            setQuoteText("");
                            setQuoteNote("");
                          }
                        }}
                      >
                        保存摘录
                      </button>
                    </div>
                  </div>
                )}

                {stamp && !l.receipt && (
                  <div className="panel">
                    <h3>给对方一枚回执</h3>
                    <p>
                      拆阅状态已经自动更新。还想给对方留句话吗？回执只能寄一次。
                    </p>
                    <div className="tools">
                      {[
                        "已阅",
                        "稍后细读",
                        "容我慢慢作答",
                        "展信甚喜",
                        "收到啦",
                        "我认真看完了",
                      ].map((s) => (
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
                        if (!(alarm > Date.now()))
                          return say("请选择未来的时间");
                        if (await act("mark", { id, alarm }, "书签已夹好"))
                          H(false);
                      }}
                    >
                      保存书签
                    </button>
                    {!!l.alarm && (
                      <button
                        onClick={() =>
                          act("mark", { id, alarm: 0 }, "已移除书签")
                        }
                      >
                        移除
                      </button>
                    )}
                  </div>
                )}

                {related.length > 0 && (
                  <div className="readRelated">
                    <h3>相关书信</h3>
                    {related.map((o) => (
                      <a className="thread" key={o.id} href={"#read/" + o.id}>
                        {o.id === l.parent ? "原信" : "后续"} · {o.title}
                        <ChevronRight />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>

        {phase !== "open" ? (
          <section
            className={"envelopeStage" + (isUnsealing ? " unsealing" : "")}
          >
            <div className="envelopeMeta">
              <small>SEALED LETTER</small>
              <h2>{l.title || "一封来信"}</h2>
              <p>
                来自 {l.pen} · {date(l.created)}
                {l.music ? " · 附配乐《" + musicNames[l.music] + "》" : ""}
                {l.photos?.length ? " · 含 " + l.photos.length + " 张插图" : ""}
              </p>
            </div>
            <div className="worktop envelopeDesk">
              <EnvelopeRitual letter={l} phase={phase} onUnseal={unseal} />
            </div>
            <div className="envelopeAction">
              <button
                type="button"
                className="primary"
                onClick={unseal}
                disabled={isUnsealing}
              >
                <MailOpen />
                {phase === "crack"
                  ? "启封火漆…"
                  : phase === "flap"
                    ? "掀开封口…"
                    : phase === "slide"
                      ? "抽出信纸…"
                      : "拆开信封"}
              </button>
              <p className="muted">
                {l.author === 0
                  ? "这是一封仅你可见的试投信，轻触火漆印章或按钮即可体验启封。"
                  : mine || !initialUnread.current
                    ? "重温这封信的信封与火漆，轻触即可再次启封。"
                    : "轻触火漆印章或点击按钮拆阅。拆开后，寄信人会看到「已拆阅」。"}
              </p>
            </div>
          </section>
        ) : (
          <div className="readMain">
            <div className="toolbar readMobileBar">
              <span>{statusLabel}</span>
              <div className="readerViewBtns">
                <button type="button" onClick={replayEnvelope}>
                  <Mail />
                  重看信封
                </button>
                <button type="button" onClick={() => Plain(!plain)}>
                  {plain ? "原信样式" : "纯净阅读"}
                </button>
              </div>
            </div>
            <Sheet
              letter={
                plain ? { ...l, paper: "blank", face: "song", ruled: 0 } : l
              }
            >
              <div className="topline">
                <span>
                  {mine ? "寄给 " + state.partner : "来自 " + l.pen}
                  <br />
                  {date(l.created)}
                </span>
                <Postage n={l.stamp} />
              </div>
              <h2>{l.title}</h2>
              <article ref={articleRef} className={large ? "large" : ""}>
                {loadingBody
                  ? "正在展开信纸…"
                  : renderBodyWithHighlight(l.body, highlight)}
              </article>
              <PhotoStrip photos={l.photos} />
              <p className="pen">{l.pen}</p>
              {l.receipt && <div className="seal">{l.receipt}</div>}
            </Sheet>
          </div>
        )}
      </div>
    </div>
  );
}
