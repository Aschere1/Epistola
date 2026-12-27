import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { fetchLetters } from "../api";
import { date, go, type Letter, type Props } from "../types";
import { Postage } from "./Brand";
import { WaxSeal } from "./WaxSeal";

export function Book({ state, say }: Pick<Props, "state" | "say">) {
  const [allLetters, setAllLetters] = useState<Letter[] | null>(null);
  const [year, setYear] = useState("all");
  const [asc, setAsc] = useState(true);
  const [withPhotos, setWithPhotos] = useState(true);
  const [pageBreak, setPageBreak] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchLetters()
      .then((list) => {
        if (alive)
          setAllLetters(
            list.filter((l) => l.author !== 0 && !l.pendingDelivery),
          );
      })
      .catch(() => {
        if (alive) {
          say("加载全部信件失败，已显示当前已载入的信件");
          setAllLetters(
            state.letters.filter((l) => l.author !== 0 && !l.pendingDelivery),
          );
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const years = useMemo(() => {
    if (!allLetters) return [];
    const set = new Set(
      allLetters.map((l) => String(new Date(l.created).getFullYear())),
    );
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [allLetters]);

  const letters = useMemo(() => {
    if (!allLetters) return [];
    const filtered =
      year === "all"
        ? allLetters
        : allLetters.filter(
            (l) => String(new Date(l.created).getFullYear()) === year,
          );
    return filtered
      .slice()
      .sort((a, b) => (asc ? a.created - b.created : b.created - a.created));
  }, [allLetters, year, asc]);

  const totalChars = useMemo(
    () => letters.reduce((sum, l) => sum + (l.body?.length || 0), 0),
    [letters],
  );

  const spanText = useMemo(() => {
    if (!letters.length) return "";
    const sorted = letters.slice().sort((a, b) => a.created - b.created);
    const first = date(sorted[0].created);
    const last = date(sorted[sorted.length - 1].created);
    return first === last ? first : first + " — " + last;
  }, [letters]);

  return (
    <div className="bookView">
      <div className="noPrint">
        <div className="toolbar">
          <button className="back" onClick={() => go("box")}>
            <ArrowLeft />
            回信匣
          </button>
          <button
            type="button"
            className="primary"
            disabled={!letters.length}
            onClick={() => window.print()}
          >
            <Printer />
            打印 / 存为 PDF
          </button>
        </div>
        <div className="panel bookControls">
          <div className="bookControlRow">
            <label>
              年份范围
              <select
                aria-label="选择书信册年份"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              >
                <option value="all">全部年份</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y} 年
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={asc}
                onChange={(e) => setAsc(e.target.checked)}
              />
              按时间正序排列（像书一样从头读）
            </label>
            <label>
              <input
                type="checkbox"
                checked={withPhotos}
                onChange={(e) => setWithPhotos(e.target.checked)}
              />
              包含随信插图
            </label>
            <label>
              <input
                type="checkbox"
                checked={pageBreak}
                onChange={(e) => setPageBreak(e.target.checked)}
              />
              打印时每封信另起一页
            </label>
          </div>
          <p className="muted">
            点击上方「打印 / 存为 PDF」，在系统打印对话框将目标选为「另存为
            PDF」并勾选「背景图形」，即可获得带信纸色调、邮票与插图的打印级电子书。不含草稿与试投信。
          </p>
        </div>
      </div>

      {!allLetters ? (
        <p className="empty">正在装订书信册…</p>
      ) : !letters.length ? (
        <p className="empty">这个时间范围内还没有已送达的往来书信。</p>
      ) : (
        <div className="bookPages">
          <section className="bookCover">
            <small>EPISTOLA · PRIVATE ANTHOLOGY</small>
            <h1>{year === "all" ? "往来书信集" : year + " 年度书信册"}</h1>
            <p className="bookAuthors">
              {state.user.name} ＆ {state.partner}
            </p>
            <div className="bookCoverSeal">
              <WaxSeal wax="fleur" size={56} />
            </div>
            <p className="bookMeta">
              共收录 {letters.length} 封往来书信 · 约{" "}
              {totalChars.toLocaleString("zh-CN")} 字
              <br />
              {spanText}
            </p>
          </section>

          <section className="bookToc">
            <h2>目录与时间轴</h2>
            <small>CHRONOLOGY</small>
            <ol>
              {letters.map((l, idx) => (
                <li key={l.id}>
                  <span className="tocIdx">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="tocTitle">{l.title}</span>
                  <span className="tocDots" />
                  <span className="tocMeta">
                    {l.pen} · {date(l.created)}
                    {l.photos?.length ? " · " + l.photos.length + "图" : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {letters.map((l, idx) => {
            const mine = l.author === state.user.id;
            return (
              <article
                key={l.id}
                className={
                  "bookEntry page-" +
                  (l.paper || "classic") +
                  (pageBreak ? " bookPageBreak" : "")
                }
              >
                <div className="bookEntryTop">
                  <div>
                    <small>
                      NO. {String(idx + 1).padStart(2, "0")} · {date(l.created)}
                    </small>
                    <p>
                      {mine
                        ? l.pen + " 寄给 " + state.partner
                        : l.pen + " 寄来"}
                    </p>
                  </div>
                  <Postage n={l.stamp} />
                </div>
                <h3>{l.title}</h3>
                <div className="bookEntryBody">{l.body}</div>
                {withPhotos && l.photos && l.photos.length > 0 && (
                  <div className={"photoStrip count-" + l.photos.length}>
                    {l.photos.map((ph, pidx) => (
                      <figure
                        key={ph.id}
                        className={"printCard tilt-" + (pidx % 2)}
                      >
                        <img
                          src={"/api/photo/" + ph.id}
                          alt={ph.caption || "信内插图"}
                        />
                        {ph.caption && <figcaption>{ph.caption}</figcaption>}
                      </figure>
                    ))}
                  </div>
                )}
                <p className="bookEntryPen">{l.pen}</p>
                {l.receipt && <div className="seal">{l.receipt}</div>}
                <div className="bookEntryMark" aria-hidden="true">
                  ❦
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
