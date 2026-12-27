import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock, Mail, Send } from "lucide-react";
import {
  date,
  dateTimeShort,
  go,
  names,
  type Draft,
  type Letter,
  type Props,
} from "../types";
import { Postage } from "./Brand";
import { Music } from "./Music";
import { PhotoPicker, PhotoStrip } from "./Photos";
import { EnvelopeRitual, Sheet, Stationery } from "./Stationery";

function toLocalInput(ts: number) {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    "-" +
    pad(d.getMonth() + 1) +
    "-" +
    pad(d.getDate()) +
    "T" +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes())
  );
}

function nextMorningEight() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return d.getTime();
}

export function Editor({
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
    [saved, S] = useState(true),
    [scheduled, setScheduled] = useState(
      !!(draft.deliverAt && draft.deliverAt > Date.now()),
    ),
    [deliverInput, setDeliverInput] = useState(() =>
      draft.deliverAt && draft.deliverAt > Date.now()
        ? toLocalInput(draft.deliverAt)
        : toLocalInput(nextMorningEight()),
    );

  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    D(draft);
  }, [draft]);

  useEffect(() => {
    if (preview) return;
    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = taRef.current;
        if (!el) return;
        el.style.height = "0px";
        el.style.height = el.scrollHeight + 2 + "px";
      });
    };
    fit();
    const fonts = document.fonts;
    void fonts?.ready.then(fit);
    fonts?.addEventListener?.("loadingdone", fit);
    window.addEventListener("resize", fit);
    let ro: ResizeObserver | undefined;
    if (taRef.current && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(fit);
      ro.observe(taRef.current);
    }
    return () => {
      cancelAnimationFrame(raf);
      fonts?.removeEventListener?.("loadingdone", fit);
      window.removeEventListener("resize", fit);
      ro?.disconnect();
    };
  }, [d.body, d.face, d.paper, preview]);

  function edit(v: Partial<Draft>) {
    const next = { ...d, ...v, created: Date.now() };
    D(next);
    try {
      save(next, d);
      S(true);
    } catch {
      S(false);
      if (next.photos?.length)
        say("本机草稿空间不足，可先减少插图数量或寄出旧草稿");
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

  function applySchedulePreset(ts: number) {
    setScheduled(true);
    setDeliverInput(toLocalInput(ts));
    edit({ deliverAt: ts });
  }

  const resolvedDeliverAt = scheduled ? new Date(deliverInput).getTime() : 0;

  return (
    <div className={preview ? "sheet" : "editorWorkspace"}>
      <div className="toolbar">
        <a href="#draft">
          <ArrowLeft />
          草稿
        </a>
        <span className={saved ? "muted" : "red"}>
          {saved ? "已存于本机" : "保存失败，请先复制原文"} · {d.body.length} 字
          {d.photos?.length ? " · " + d.photos.length + " 图" : ""}
        </span>
      </div>
      {cloud}
      {preview ? (
        <div className="editorPreviewWrap">
          <div className="worktop previewEnvelopeDesk">
            <EnvelopeRitual
              letter={{
                paper: d.paper,
                pen: d.pen || "落款",
                wax: d.wax,
                title: d.title || "无题",
                created: Date.now(),
              }}
              phase="sealed"
            />
          </div>
          {d.music && <Music preview track={d.music} key={d.music} />}
          <Sheet letter={d}>
            <div className="topline">
              <span>
                致 {partner}
                <br />
                {date(Date.now())}
              </span>
              <Postage n={d.stamp} />
            </div>
            <div className="proof">封缄前校阅 · {names[d.stamp]}笺</div>
            <h2>{d.title || "无题"}</h2>
            <article>{d.body}</article>
            <PhotoStrip photos={d.photos} />
            <p className="pen">{d.pen}</p>
          </Sheet>
          <div className="panel schedulePanel">
            <div className="scheduleHead">
              <h3>
                <Clock /> 投递时间
              </h3>
              <div className="scheduleModes">
                <button
                  type="button"
                  aria-pressed={!scheduled}
                  onClick={() => {
                    setScheduled(false);
                    edit({ deliverAt: 0 });
                  }}
                >
                  立即寄出
                </button>
                <button
                  type="button"
                  aria-pressed={scheduled}
                  onClick={() => {
                    const ts =
                      resolvedDeliverAt > Date.now()
                        ? resolvedDeliverAt
                        : nextMorningEight();
                    applySchedulePreset(ts);
                  }}
                >
                  定时送达（时光信）
                </button>
              </div>
            </div>
            {scheduled ? (
              <div className="scheduleBody">
                <div className="schedulePresets">
                  <button
                    type="button"
                    onClick={() => applySchedulePreset(nextMorningEight())}
                  >
                    明早 8:00
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applySchedulePreset(Date.now() + 3 * 86400000)
                    }
                  >
                    三天后
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applySchedulePreset(Date.now() + 7 * 86400000)
                    }
                  >
                    一周后
                  </button>
                </div>
                <label>
                  指定送达时间
                  <input
                    aria-label="送达时间"
                    type="datetime-local"
                    value={deliverInput}
                    onChange={(e) => {
                      setDeliverInput(e.target.value);
                      const ts = new Date(e.target.value).getTime();
                      if (Number.isFinite(ts)) edit({ deliverAt: ts });
                    }}
                  />
                </label>
                <p className="muted">
                  到点前这封信会安静存放在邮路中，对方完全看不到，也不会提前收到通知。
                </p>
              </div>
            ) : (
              <p className="muted">
                立即投递到对方信箱。如需等明天或纪念日再送达，可切换为时光信。
              </p>
            )}
          </div>
          <div className="toolbar">
            <button onClick={() => V(false)} disabled={busy}>
              继续修改
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                const deliverAt = scheduled
                  ? new Date(deliverInput).getTime()
                  : 0;
                if (
                  scheduled &&
                  (!Number.isFinite(deliverAt) || deliverAt <= Date.now())
                )
                  return say("定时送达请选择未来的时间");
                B(true);
                const payload = { ...d, deliverAt };
                const okMsg = scheduled
                  ? "时光信已封缄，将于 " + dateTimeShort(deliverAt) + " 送达"
                  : "信已寄出";
                if (await act("send", payload, okMsg)) {
                  save();
                  go("desk");
                } else B(false);
              }}
            >
              {scheduled ? <Clock /> : <Send />}
              {busy ? "投递中…" : scheduled ? "定时封缄投递" : "确认寄出"}
            </button>
          </div>
          <p className="muted">
            {scheduled
              ? "在送达时间之前，你可以在信匣里取消投递并退回草稿。"
              : "寄出后不能撤回或修改。若网络中断，可用这份草稿重试。"}
          </p>
        </div>
      ) : (
        <div className="editorGrid">
          <aside className="editorRail">
            {parent && (
              <details className="original" open={innerWidth > 1020}>
                <summary>对照原信 · {parent.title}</summary>
                <article>{parent.body}</article>
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const selected = window.getSelection()?.toString().trim();
                    if (!selected || !parent.body.includes(selected))
                      return say("先在原信中选中一段文字");
                    edit({
                      body: (d.body + "\n「" + selected + "」\n").slice(
                        0,
                        50000,
                      ),
                    });
                  }}
                >
                  引用选段
                </button>
              </details>
            )}
            <Stationery d={d} edit={edit} />
            <PhotoPicker
              photos={d.photos || []}
              onChange={(photos) => edit({ photos })}
              say={say}
            />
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
          </aside>
          <div className="editorMain">
            <Sheet letter={d}>
              <div className="topline">
                <span>
                  致 {partner}
                  <br />
                  {date(Date.now())}
                </span>
                <Postage n={d.stamp} />
              </div>
              <input
                className="title"
                aria-label="信件标题"
                placeholder="标题（选填）"
                value={d.title}
                maxLength={100}
                onChange={(e) => edit({ title: e.target.value })}
              />
              <textarea
                ref={taRef}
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
            </Sheet>
            <div className="toolbar editorFootBar">
              <button onClick={() => go("draft")} disabled={busy}>
                稍后再写
              </button>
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
