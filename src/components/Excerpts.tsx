import { useState } from "react";
import { ArrowLeft, ArrowRight, Quote, Search, Trash2 } from "lucide-react";
import { date, go, type Props } from "../types";

export function Excerpts({
  state,
  act,
  onJump,
}: Pick<Props, "state" | "act"> & {
  onJump: (lid: string, quote: string) => void;
}) {
  const [q, setQ] = useState("");
  const list = state.excerpts ?? [];
  const letterMap = new Map(state.letters.map((l) => [l.id, l]));

  const visible = list.filter((e) => {
    if (!q.trim()) return true;
    const src = letterMap.get(e.lid);
    return [e.quote, e.note, src?.title || "", src?.pen || ""]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase());
  });

  return (
    <div className="sheet">
      <div className="toolbar">
        <button className="back" onClick={() => go("box")}>
          <ArrowLeft />
          回信匣
        </button>
        <span className="muted">共 {list.length} 条 · 仅本人可见</span>
      </div>
      <div className="heading">
        <h2>摘录本</h2>
        <small>EXCERPTS</small>
      </div>
      {list.length > 0 && (
        <div className="filters">
          <label style={{ marginLeft: 0, flex: 1 }}>
            <Search />
            <input
              aria-label="搜索摘录"
              placeholder="搜索摘录句子、随记或信件标题"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>
      )}
      {visible.map((item) => {
        const src = letterMap.get(item.lid);
        return (
          <article key={item.id} className="panel excerptCard">
            <div className="excerptQuote">
              <Quote className="excerptIcon" />
              <p>{item.quote}</p>
            </div>
            {item.note && <p className="excerptNote">随记：{item.note}</p>}
            <div className="excerptFoot">
              <span className="muted">
                {src ? src.title + " · " + src.pen : "原信"} ·{" "}
                {date(item.created)}
              </span>
              <div className="excerptActions">
                {src && (
                  <button
                    type="button"
                    onClick={() => onJump(item.lid, item.quote)}
                  >
                    回到原信
                    <ArrowRight />
                  </button>
                )}
                <button
                  type="button"
                  className="icon"
                  aria-label="删除摘录"
                  onClick={() => {
                    if (confirm("移除这条摘录？不会影响原信。"))
                      void act("excerpt-delete", { id: item.id }, "已移除摘录");
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          </article>
        );
      })}
      {!visible.length && (
        <p className="empty">
          {list.length
            ? "没有找到匹配的摘录。"
            : "还没有收过摘录。读信时选中打动你的句子，点「收摘录」就会留在这里。"}
        </p>
      )}
    </div>
  );
}
