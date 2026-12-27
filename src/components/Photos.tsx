import { useEffect, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { compressLetterPhoto } from "../api";
import type { DraftPhoto, LetterPhoto } from "../types";

type DisplayPhoto = {
  key: string;
  src: string;
  caption: string;
};

export function PhotoStrip({
  photos,
}: {
  photos?: (DraftPhoto | LetterPhoto)[];
}) {
  const [active, setActive] = useState<DisplayPhoto | null>(null);
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActive(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  if (!photos?.length) return null;
  const items: DisplayPhoto[] = photos.map((p, idx) => ({
    key: "id" in p ? p.id : "draft-" + idx,
    src: "id" in p ? "/api/photo/" + p.id : p.data,
    caption: p.caption || "",
  }));

  return (
    <>
      <div className={"photoStrip count-" + items.length}>
        {items.map((item, idx) => (
          <figure key={item.key} className={"printCard tilt-" + (idx % 2)}>
            <button
              type="button"
              className="printTrigger"
              aria-label={
                item.caption ? "查看大图：" + item.caption : "查看大图"
              }
              onClick={() => setActive(item)}
            >
              <img
                src={item.src}
                alt={item.caption || "信内插图"}
                loading="lazy"
              />
            </button>
            {item.caption && <figcaption>{item.caption}</figcaption>}
          </figure>
        ))}
      </div>
      {active && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="插图预览"
          onClick={() => setActive(null)}
        >
          <div className="lightboxInner" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightboxClose"
              aria-label="关闭大图"
              onClick={() => setActive(null)}
            >
              <X />
            </button>
            <img src={active.src} alt={active.caption || "信内插图"} />
            {active.caption && <p>{active.caption}</p>}
          </div>
        </div>
      )}
    </>
  );
}

export function PhotoPicker({
  photos,
  onChange,
  say,
}: {
  photos: DraftPhoto[];
  onChange: (next: DraftPhoto[]) => void;
  say: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const room = 4 - photos.length;
    if (room <= 0) return say("一封信最多附 4 张插图");
    setBusy(true);
    try {
      const added: DraftPhoto[] = [];
      for (const file of Array.from(list).slice(0, room)) {
        const data = await compressLetterPhoto(file);
        added.push({ data, caption: "" });
      }
      if (added.length) onChange([...photos, ...added]);
      if (list.length > room) say("已添加前 " + room + " 张，每封信最多 4 张");
    } catch (e) {
      say((e as Error).message || "图片处理失败，请换一张再试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="photoEditor">
      <div className="photoEditorHead">
        <span>随信插图（{photos.length}/4）</span>
        {photos.length < 4 && (
          <label className="picker photoAddBtn">
            <ImagePlus />
            {busy ? "压缩中…" : "附一张照片"}
            <input
              aria-label="添加信内插图"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={busy}
              onChange={(e) => {
                const files = e.target.files;
                void addFiles(files).finally(() => {
                  e.target.value = "";
                });
              }}
            />
          </label>
        )}
      </div>
      {photos.length > 0 && (
        <div className="photoEditorGrid">
          {photos.map((p, idx) => (
            <div key={idx} className="photoDraftItem">
              <div className="photoDraftThumb">
                <img src={p.data} alt={p.caption || "插图预览"} />
                <button
                  type="button"
                  className="photoRemove"
                  aria-label={"移除第 " + (idx + 1) + " 张插图"}
                  onClick={() => onChange(photos.filter((_, i) => i !== idx))}
                >
                  <X />
                </button>
              </div>
              <input
                aria-label={"第 " + (idx + 1) + " 张插图附言"}
                placeholder="给这张照片写句附言（选填）"
                maxLength={60}
                value={p.caption || ""}
                onChange={(e) =>
                  onChange(
                    photos.map((item, i) =>
                      i === idx ? { ...item, caption: e.target.value } : item,
                    ),
                  )
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
