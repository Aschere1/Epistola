import { useId } from "react";
import { thumbs } from "../thumbs";
import {
  date,
  faces,
  music,
  papers,
  resolveWax,
  samples,
  waxSeals,
  type Draft,
  type Letter,
} from "../types";
import { Music } from "./Music";
import { WaxSeal } from "./WaxSeal";

export function stock(d?: Pick<Draft, "paper">) {
  return samples.findIndex((s) => s.id === d?.paper);
}

export function Thumb({ n }: { n: number }) {
  return (
    <img alt="" className="mini" src={"data:image/webp;base64," + thumbs[n]} />
  );
}

export function Cover({ n }: { n: number }) {
  return (
    <img
      alt={samples[n].title + "信封"}
      className="envelope"
      src={"/post-v1/" + n + "-cover.webp"}
    />
  );
}

export type UnsealPhase = "sealed" | "crack" | "flap" | "slide" | "open";

export function EnvelopeRitual({
  letter,
  phase = "sealed",
  onUnseal,
}: {
  letter: Pick<Letter, "paper" | "pen" | "wax" | "title" | "created">;
  phase?: UnsealPhase;
  onUnseal?: () => void;
}) {
  const n = stock(letter);
  const page = letter.paper || "classic";
  const wax = resolveWax(letter.paper, letter.wax);
  const coverUrl = n >= 0 ? "/post-v1/" + n + "-cover.webp" : "";
  const coverStyle = coverUrl
    ? ({ "--env-cover": `url(${coverUrl})` } as React.CSSProperties)
    : undefined;

  return (
    <div
      className={
        "env3d " +
        (n >= 0 ? "envArt" : "envLinen page-" + page) +
        " phase-" +
        phase
      }
      style={coverStyle}
      onClick={phase === "sealed" ? onUnseal : undefined}
      role={onUnseal ? "button" : "img"}
      tabIndex={onUnseal && phase === "sealed" ? 0 : undefined}
      aria-label={onUnseal ? "轻触拆开信封" : "封缄信封预览"}
      onKeyDown={(e) => {
        if (
          onUnseal &&
          phase === "sealed" &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          onUnseal();
        }
      }}
    >
      <div className="envShadow" aria-hidden="true" />
      <div className="envBack" aria-hidden="true" />
      <div className="envLetterCard" aria-hidden="true">
        <div className="envLetterHead">
          <span>{letter.pen}</span>
          <span>{date(letter.created || Date.now())}</span>
        </div>
        <strong>{letter.title || "一封来信"}</strong>
        <div className="envLetterLines">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="envFrontPocket" aria-hidden="true">
        {n < 0 && <span className="envFrom">{letter.pen}</span>}
      </div>
      <div className="envTopFlap" aria-hidden="true">
        <div className="envFlapFront" />
        <div className="envFlapBack" />
      </div>
      <div className="envSealWrap" aria-hidden="true">
        <span className="waxBurst" />
        <WaxSeal wax={wax} size={64} />
      </div>
    </div>
  );
}

export function Folio({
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
  const fid = useId();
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
              id={fid}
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
          <rect width="100%" height="100%" fill={"url(#" + fid + ")"} />
        </svg>
        <div className="ink">{children}</div>
      </div>
      {part(390, h - 390)}
    </div>
  );
}

export function Sheet({
  letter: d,
  children,
}: {
  letter: Pick<Draft, "paper" | "face" | "ruled" | "stamp">;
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

export function Stationery({
  d,
  edit,
}: {
  d: Draft;
  edit: (x: Partial<Draft>) => void;
}) {
  const activeWax = resolveWax(d.paper, d.wax);
  return (
    <details className="choose" open>
      <summary>
        信纸、火漆、字体与配乐　·　{samples[stock(d)]?.title}
        {papers.find((p) => p[0] === (d.paper || "classic"))?.[1]}{" "}
        {d.music ? " ♫" : ""}
      </summary>
      <div className="stockList">
        {samples.map((item, i) => (
          <button
            key={item.id}
            aria-pressed={stock(d) === i}
            onClick={() => edit({ paper: item.id, wax: item.defaultWax })}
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

      <div className="waxPicker" role="group" aria-label="火漆印章">
        <span className="waxPickerLabel">火漆印章</span>
        <div className="waxGrid">
          {waxSeals.map((w) => (
            <button
              key={w.id}
              type="button"
              className="waxChoice"
              aria-pressed={activeWax === w.id}
              onClick={() => edit({ wax: w.id })}
            >
              <WaxSeal wax={w.id} size={34} />
              <span>{w.label}</span>
            </button>
          ))}
        </div>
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
