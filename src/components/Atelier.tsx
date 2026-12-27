import { useState } from "react";
import { faces, samples } from "../types";
import { Cover, Folio, Thumb } from "./Stationery";

export function Atelier() {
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
        {faces.map(([v, label]) => (
          <button key={v} aria-pressed={face === v} onClick={() => F(v)}>
            {label}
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
