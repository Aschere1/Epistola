import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { music } from "../types";

export type MusicHandle = {
  unlockAndPlay: () => void;
};

const TARGET_VOLUME = 0.45;

function fmtTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

const DEFAULT_DUR: Record<string, string> = {
  shore: "01:20",
  meadow: "01:10",
  stroll: "01:10",
  porch: "01:10",
  rain: "01:08",
  snow: "01:08",
};

export const Music = forwardRef<
  MusicHandle,
  {
    preview?: boolean;
    auto?: boolean;
    hidden?: boolean;
    track: string;
  }
>(function Music({ preview = false, auto = true, hidden = false, track }, ref) {
  const player = useRef<HTMLAudioElement>(null);
  const fadeTimer = useRef<number>(0);
  const [playing, P] = useState(false),
    [muted, M] = useState(localStorage.epSilence === "1"),
    [blocked, B] = useState(false),
    [progress, setProgress] = useState(0),
    [clock, setClock] = useState("");

  function fadeIn(a: HTMLAudioElement) {
    clearInterval(fadeTimer.current);
    if (a.muted) {
      a.volume = TARGET_VOLUME;
      return;
    }
    let step = 0;
    a.volume = 0.08;
    fadeTimer.current = window.setInterval(() => {
      step++;
      if (!player.current || step >= 10) {
        if (player.current) player.current.volume = TARGET_VOLUME;
        clearInterval(fadeTimer.current);
        return;
      }
      player.current.volume = 0.08 + ((TARGET_VOLUME - 0.08) * step) / 10;
    }, 100);
  }

  function play() {
    const a = player.current;
    if (!a) return;
    fadeIn(a);
    const p = a.play();
    if (p) p.catch(() => B(true));
  }

  useImperativeHandle(ref, () => ({
    unlockAndPlay() {
      if (localStorage.epSilence === "1") return;
      const a = player.current;
      if (!a) return;
      a.muted = false;
      M(false);
      play();
    },
  }));

  useEffect(() => {
    const a = player.current!;
    a.volume = TARGET_VOLUME;
    if (!preview && auto && localStorage.epSilence !== "1") play();
    return () => {
      clearInterval(fadeTimer.current);
      a.pause();
      a.removeAttribute("src");
      a.load();
    };
  }, []);

  const fallbackDuration = DEFAULT_DUR[track] || "01:10";

  return (
    <div className={"melody" + (hidden ? " melodyHidden" : "")}>
      <audio
        ref={player}
        src={"/" + track + ".mp3"}
        loop
        muted={muted}
        preload={hidden ? "metadata" : "none"}
        onPlay={() => {
          P(true);
          B(false);
        }}
        onPause={() => P(false)}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          if (a.duration > 0) {
            setProgress(Math.min(100, (a.currentTime / a.duration) * 100));
            setClock(fmtTime(a.currentTime) + " / " + fmtTime(a.duration));
          }
        }}
        onEnded={(e) => {
          const a = e.currentTarget;
          if (a.loop) {
            a.currentTime = 0;
            a.play().catch(() => B(true));
          }
        }}
      />
      {!hidden && (
        <>
          <span className={"vinyl " + (playing ? "turning" : "")} />
          <div className="melodyMeta">
            <b>{music[track]}</b>
            <small>
              {blocked
                ? "轻点播放，边听边读"
                : clock
                  ? clock + " · 单曲循环"
                  : fallbackDuration + " · 单曲循环"}
            </small>
            <div
              className="melodyTrack"
              onClick={(e) => {
                const a = player.current;
                if (!a || !a.duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(
                  0,
                  Math.min(1, (e.clientX - rect.left) / rect.width),
                );
                a.currentTime = ratio * a.duration;
                setProgress(ratio * 100);
              }}
              title="点击可跳转播放进度"
            >
              <span className="melodyFill" style={{ width: progress + "%" }} />
            </div>
          </div>
          <div className="melodyBtns">
            <button
              onClick={() => {
                if (playing) player.current?.pause();
                else {
                  M(false);
                  if (player.current) player.current.muted = false;
                  play();
                }
              }}
            >
              {playing ? "暂停" : "播放"}
            </button>
            {!preview && (
              <button
                onClick={() => {
                  const nextMuted = !muted;
                  localStorage.epSilence = nextMuted ? "1" : "0";
                  M(nextMuted);
                  if (player.current) player.current.muted = nextMuted;
                  if (!nextMuted && !playing) play();
                }}
              >
                {muted ? "开声" : "静音"}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
});
