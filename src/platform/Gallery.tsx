import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Play, Pause, LoaderCircle } from "lucide-react";
import { Dialog, Photo } from "./ui";
import { Row } from "./model";
export function Gallery({
  item,
  fit = "cover",
}: {
  item: Row;
  fit?: "cover" | "contain";
}) {
  const [full, setFull] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const primary = item.image || item.heroImage || item.thumbnail;
  const media = (
    item.images?.length ? item.images : primary ? [primary] : []
  ).map((url: string) => ({ url, video: false }));
  if (item.videoUrl)
    media.splice(
      Math.min(item.videoPosition ?? media.length, media.length),
      0,
      { url: item.videoUrl, video: true },
    );
  useEffect(() => {
    setIndex(0);
    trackRef.current?.scrollTo?.({ left: 0, behavior: "auto" });
  }, [item.id]);
  const goTo = (next: number) => {
    const el = trackRef.current;
    if (!el || !media.length) return;
    const clamped = Math.max(0, Math.min(media.length - 1, next));
    setIndex(clamped);
    el.scrollTo?.({ left: el.clientWidth * clamped, behavior: "smooth" });
  };
  const contain = fit === "contain";
  return (
    <>
      <div className="a-gallery-wrap">
        <div
          ref={trackRef}
          className={`a-gallery${contain ? " is-contain" : ""}${media.length <= 1 ? " is-single" : ""}`}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.clientWidth > 0) {
              setIndex(Math.round(el.scrollLeft / el.clientWidth));
            }
          }}
        >
          {media.length ? (
            media.map((m: any, i: number) =>
              m.video ? (
                <GalleryVideo key={m.url} src={m.url} contain={contain} />
              ) : (
                <button
                  key={m.url}
                  type="button"
                  onClick={() => setFull(m.url)}
                  aria-label={`View image ${i + 1} full screen`}
                >
                  <Photo src={m.url} alt={item.title || item.name} />
                </button>
              ),
            )
          ) : (
            <button type="button">
              <Photo alt="No item photos yet" />
            </button>
          )}
        </div>
      </div>
      {media.length > 1 && (
        <div className="a-gallery-dots" aria-hidden="true">
          {media.map((m: any, i: number) => (
            <button
              type="button"
              key={m.url + i}
              className={i === index ? "active" : ""}
              onClick={() => goTo(i)}
            />
          ))}
        </div>
      )}
      <div className="a-gallery-count">
        {media.length > 1
          ? `${index + 1} / ${media.length} · ${item.videoUrl ? "Photos & video" : "Photos"}`
          : "Tap photo to enlarge"}
      </div>
      {full && (
        <Dialog title="Photo preview" wide onClose={() => setFull(null)}>
          <img
            src={full}
            alt={item.title || item.name}
            className="a-full-image"
          />
        </Dialog>
      )}
    </>
  );
}
// Videos play with sound unless the visitor muted one (remembered while the tab is open).
let soundWanted = true;
export function playWithSound(video: HTMLVideoElement, onMuted: (muted: boolean) => void) {
  video.muted = !soundWanted;
  onMuted(video.muted);
  return video.play().catch(() => {
    // Browsers can refuse sound before the visitor has tapped the page: play muted instead.
    if (video.muted) return;
    video.muted = true;
    onMuted(true);
    return video.play().catch(() => undefined);
  });
}
function GalleryVideo({
  src,
  contain = false,
}: {
  src: string;
  contain?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(() => !soundWanted),
    [playing, setPlaying] = useState(false),
    [loading, setLoading] = useState(false),
    [progress, setProgress] = useState(0);
  useEffect(() => {
    const video = ref.current!;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void playWithSound(video, setMuted);
        else video.pause();
      },
      { threshold: 0.6 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      style={{
        position: "relative",
        flex: "0 0 100%",
        scrollSnapAlign: "center",
        height: contain ? "min(72dvh, 640px)" : "min(52dvh,460px)",
        background: contain ? "#111613" : undefined,
      }}
    >
      <video
        ref={ref}
        src={src}
        playsInline
        preload="none"
        muted={muted}
        loop
        style={{
          width: "100%",
          height: "100%",
          objectFit: contain ? "contain" : "cover",
        }}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) =>
          setProgress(
            e.currentTarget.duration
              ? e.currentTarget.currentTime / e.currentTarget.duration
              : 0,
          )
        }
      />
      {loading && (
        <LoaderCircle
          className="spin"
          style={{
            position: "absolute",
            left: "46%",
            top: "45%",
            color: "#06c167",
          }}
        />
      )}
      <button
        className="a-icon"
        aria-label={playing ? "Pause video" : "Play video"}
        onClick={() => {
          const video = ref.current;
          if (!video) return;
          if (playing) video.pause();
          else {
            // A tap counts as permission, so play with sound if they want it.
            video.muted = !soundWanted;
            setMuted(video.muted);
            void video.play();
          }
        }}
        style={{ position: "absolute", bottom: 18, left: 14 }}
      >
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <button
        className="a-icon"
        aria-label={muted ? "Unmute video" : "Mute video"}
        onClick={() => {
          soundWanted = muted;
          if (ref.current) ref.current.muted = !muted;
          setMuted(!muted);
        }}
        style={{ position: "absolute", bottom: 18, right: 14 }}
      >
        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        {muted && soundWanted && <span className="a-sound-hint">Tap for sound</span>}
      </button>
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 4,
          background: "#d9f4e4",
          cursor: "pointer",
        }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (ref.current?.duration)
            ref.current.currentTime =
              ((e.clientX - rect.left) / rect.width) * ref.current.duration;
        }}
      >
        <div
          style={{
            width: `${progress * 100}%`,
            height: "100%",
            background: "#06c167",
          }}
        />
      </div>
    </div>
  );
}
