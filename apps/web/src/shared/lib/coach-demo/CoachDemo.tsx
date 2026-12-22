"use client";

import { useEffect, useState, type ReactNode } from "react";
import { loadDemoManifest, resolveDemoVideo } from "./manifest";

/**
 * 시범 재생 속도. 원본은 1초 안에 내려가 `tempo_too_fast` 기준보다 빠르다.
 * 시범을 따라 한 사람이 "너무 빠름"을 듣지 않게 늦춘다.
 */
const PLAYBACK_RATE = 0.6;

const slowDown = (video: HTMLVideoElement | null) => {
  // 영상을 불러올 때 playbackRate가 default 값으로 돌아가므로 default를 바꾼다
  if (video) video.defaultPlaybackRate = video.playbackRate = PLAYBACK_RATE;
};

/**
 * 코치 시범 루프. characterId×exerciseId로 매니페스트에서 mp4를 골라 <video> 재생한다.
 * mp4/매니페스트가 없으면 children(플레이스홀더)을 유지한다 — 선구축, audio 폴백과 동형.
 * 판정과 동기화하지 않는 독립 루프다 (TRD-FE §6.2).
 */
export function CoachDemo({
  characterId,
  exerciseId,
  className,
  children,
}: {
  characterId: string;
  exerciseId: string;
  className?: string;
  children?: ReactNode; // 폴백 플레이스홀더
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadDemoManifest().then((m) => {
      if (alive)
        setSrc(m ? resolveDemoVideo(m, characterId, exerciseId) : null);
    });
    return () => {
      alive = false;
    };
  }, [characterId, exerciseId]);

  if (!src) return <>{children}</>;
  return (
    <video
      ref={slowDown}
      className={className}
      src={src}
      autoPlay
      loop
      muted
      playsInline
      preload="auto"
    />
  );
}
