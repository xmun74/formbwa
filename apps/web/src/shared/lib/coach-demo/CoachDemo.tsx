"use client";

import { useEffect, useState, type ReactNode } from "react";
import { loadDemoManifest, resolveDemoVideo } from "./manifest";

/**
 * 시범 재생 속도 (적지 않으면 1). 모션 파일로 만든 스쿼트는 1초 안에 내려가 `tempo_too_fast`
 * 기준보다 빠르다. 시범을 따라 한 사람이 "너무 빠름"을 듣지 않게 늦춘다.
 * 숫자로 적은 동작은 처음부터 알맞은 빠르기로 만든다.
 */
const PLAYBACK_RATES: Record<string, number> = {
  "character1-squat": 0.6,
  "character2-squat": 0.6,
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
      key={src}
      ref={(video) => {
        if (!video) return;
        // 영상을 불러올 때 playbackRate가 default 값으로 돌아가므로 default도 바꾼다
        const rate = PLAYBACK_RATES[`${characterId}-${exerciseId}`] ?? 1;
        video.defaultPlaybackRate = video.playbackRate = rate;
      }}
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
