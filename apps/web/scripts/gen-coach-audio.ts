/**
 * 코치 멘트(mnemonics.ts) → Typecast API → public/audio/{coachId}/*.mp3 + manifest.json.
 * 앱은 mp3가 있으면 자동 재생, 없으면 Web Speech 폴백(shared/lib/audio) — 코드 변경 0으로 전환.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MNEMONICS } from "../src/views/workout/model/mnemonics";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(HERE, "..");
const AUDIO_DIR = path.join(WEB, "public/audio");
const API_URL = "https://api.typecast.ai/v1/text-to-speech";
const API_KEY = process.env.TYPECAST_API_KEY;

interface VoiceCfg {
  voiceId: string;
  model?: string;
}

const voices = JSON.parse(
  readFileSync(path.join(HERE, "voices.json"), "utf8"),
) as Record<string, VoiceCfg>;

type Lines = Record<string, string[]>;

/** 모든 운동이 함께 쓰는 대사: 동기부여, 칭찬, 막판 카운트다운(count1..count5) */
const commonLines = ({
  motivation,
  good_rep,
  countdown,
}: (typeof MNEMONICS)[keyof typeof MNEMONICS]): Lines => ({
  motivation,
  good_rep,
  ...Object.fromEntries(countdown.map((line, i) => [`count${i + 1}`, [line]])),
});

/** 스쿼트 음성은 운동이 하나일 때 만들어 파일 이름에 운동이 없다 */
const filePrefix = (exerciseId: string): string =>
  exerciseId === "squat" ? "" : `${exerciseId}-`;

const synth = async (text: string, cfg: VoiceCfg): Promise<Buffer> => {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": API_KEY as string,
    },
    body: JSON.stringify({
      voice_id: cfg.voiceId,
      text,
      model: cfg.model ?? "ssfm-v30",
      language: "kor",
      output: { audio_format: "mp3" },
    }),
  });
  if (!res.ok) {
    throw new Error(`Typecast ${res.status}: ${await res.text()}`);
  }
  return Buffer.from(await res.arrayBuffer());
};

const main = async (): Promise<void> => {
  if (!API_KEY) throw new Error("TYPECAST_API_KEY 환경변수가 필요합니다");
  const only = process.env.COACH; // COACH=pt 처럼 지정하면 그 코치만 재생성
  const force = process.env.FORCE === "1"; // 기본은 없는 파일만 생성. FORCE=1이면 전체 재합성(텍스트 수정 시)
  for (const coachId of Object.keys(MNEMONICS) as (keyof typeof MNEMONICS)[]) {
    if (only && coachId !== only) continue;
    const cfg = voices[coachId];
    if (!cfg?.voiceId) {
      console.log(`[skip] ${coachId}: voices.json의 voiceId가 비어있음`);
      continue;
    }
    const dir = path.join(AUDIO_DIR, coachId);
    mkdirSync(dir, { recursive: true });
    const synthAll = async (all: Lines, prefix = ""): Promise<Lines> => {
      const clips: Lines = {};
      for (const [clipKey, lines] of Object.entries(all)) {
        const files: string[] = [];
        for (const [i, line] of lines.entries()) {
          const file = `${prefix}${clipKey}-${i + 1}.mp3`;
          const dest = path.join(dir, file);
          if (!force && existsSync(dest)) {
            console.log(`[skip] ${coachId}/${file} (이미 있음)`);
          } else {
            console.log(`[gen] ${coachId}/${file}  "${line}"`);
            writeFileSync(dest, await synth(line, cfg));
          }
          files.push(file);
        }
        clips[clipKey] = files;
      }
      return clips;
    };
    const coach = MNEMONICS[coachId];
    const clips = await synthAll(commonLines(coach));
    const exercises: Record<string, Lines> = {};
    for (const [exerciseId, lines] of Object.entries(coach.exercises)) {
      exercises[exerciseId] = await synthAll(lines, filePrefix(exerciseId));
    }
    writeFileSync(
      path.join(dir, "manifest.json"),
      JSON.stringify({ clips, exercises }, null, 2) + "\n",
    );
    console.log(
      `[done] ${coachId} — 운동 ${Object.keys(exercises).length}개 ✅`,
    );
  }
};

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
