import type { Letter, State } from "./types";

let csrf = "";
let stateEtag = "";

export function resetStateCache() {
  stateEtag = "";
}

export async function api(action: string, data?: object) {
  if (data) resetStateCache();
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
          signal: AbortSignal.timeout(25000),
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

export async function fetchState(useEtag = true): Promise<State | null> {
  const headers: Record<string, string> = {
    "X-Epistola-Visible": document.hidden ? "0" : "1",
  };
  if (useEtag && stateEtag) headers["If-None-Match"] = stateEtag;
  const r = await fetch("/api/state", {
    cache: "no-store",
    headers,
    signal: AbortSignal.timeout(12000),
  });
  if (r.status === 304) return null;
  const result = await r.json();
  if (result.csrf) csrf = result.csrf;
  if (!r.ok) throw Object.assign(Error(result.error), { status: r.status });
  const etag = r.headers.get("etag");
  stateEtag = etag && result.user ? etag : "";
  return result as State;
}

export async function fetchLetter(id: string): Promise<Letter> {
  const r = await fetch("/api/letter/" + encodeURIComponent(id), {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const result = await r.json();
  if (!r.ok) throw Object.assign(Error(result.error), { status: r.status });
  return result.letter as Letter;
}

export async function fetchLetters(params?: {
  q?: string;
  year?: string;
}): Promise<Letter[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.year) qs.set("year", params.year);
  const suffix = qs.toString() ? "?" + qs.toString() : "";
  const r = await fetch("/api/letters" + suffix, {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const result = await r.json();
  if (!r.ok) throw Object.assign(Error(result.error), { status: r.status });
  return result.letters as Letter[];
}

export async function compressSquareAvatar(file: File): Promise<string> {
  if (
    file.size > 12582912 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("请选择 12 MB 内的 JPG、PNG 或 WebP 图片");
  const im = await createImageBitmap(file);
  try {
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
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    im.close();
  }
}

export async function compressLetterPhoto(file: File): Promise<string> {
  if (
    file.size > 15728640 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("请选择 15 MB 内的 JPG、PNG 或 WebP 图片");
  const im = await createImageBitmap(file);
  try {
    const maxEdge = 1080;
    const scale = Math.min(1, maxEdge / Math.max(im.width, im.height));
    const w = Math.max(1, Math.round(im.width * scale));
    const h = Math.max(1, Math.round(im.height * scale));
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    for (const [factor, quality] of [
      [1, 0.8],
      [0.85, 0.74],
      [0.7, 0.68],
      [0.55, 0.62],
    ]) {
      canvas.width = Math.max(1, Math.round(w * factor));
      canvas.height = Math.max(1, Math.round(h * factor));
      ctx.fillStyle = "#faf8f1";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= 310000) return url;
    }
    throw Error("图片细节过多，压缩后仍偏大，请换一张再试");
  } finally {
    im.close();
  }
}
