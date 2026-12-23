/**
 * 가상 촬영 실행: `pnpm --filter @repo/pose-lab generate <운동> [이름 일부]`
 * 사람 모델이 정해진 동작을 하는 모습을 그리고, 앱과 같은 모델로 관절점을 뽑아
 * core의 회귀 테스트 데이터로 저장한다. 이름을 주면 그 동작만 다시 찍어 바꿔 넣는다.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExerciseId } from "@repo/core";
import type { SyntheticClip } from "@repo/core/synthetic";
import { listClips } from "./clips";
import { encodeClip } from "./encode";
import { openLab } from "./lab";
import { MOTIONS } from "./motions";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const STILLS = join(root, "out");
const FIXTURES = join(root, "../core/src/__fixtures__/synthetic");
/** 동시에 찍는 창의 수 */
const WINDOWS = Math.max(1, Math.min(4, availableParallelism() - 1));

const [exercise = "", filter] = process.argv.slice(2);
if (!Object.hasOwn(MOTIONS, exercise)) {
  console.error(`운동을 골라 주세요: ${Object.keys(MOTIONS).join(", ")}`);
  process.exit(1);
}
const output = join(FIXTURES, `${exercise}.json`);
const all = listClips(exercise as ExerciseId);
const clips = all.filter((c) => !filter || c.id.includes(filter));

const lab = await openLab("main");
try {
  await mkdir(STILLS, { recursive: true });
  const encoded: string[] = [];
  const queue = [...clips.entries()];

  /** 창 하나가 남은 동작을 하나씩 가져가 찍는다 */
  const shoot = async () => {
    const page = await lab.newPage();
    await page.waitForFunction(() => "record" in window);
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [i, clip] = next;
      const { still, ...recording } = await page.evaluate(
        (c) => window.record(c),
        clip,
      );
      await writeFile(
        join(STILLS, `${exercise}_${clip.id.replaceAll("/", "_")}.jpg`),
        Buffer.from(still.split(",")[1]!, "base64"),
      );
      encoded[i] = JSON.stringify(encodeClip(clip, recording));
      console.log(
        `${i + 1}/${clips.length} ${clip.id} 놓친 프레임 ${recording.missed}`,
      );
    }
  };
  await Promise.all(Array.from({ length: WINDOWS }, shoot));

  // 이번에 찍지 않은 동작은 저장돼 있던 것을 그대로 둔다
  const saved = existsSync(output)
    ? (JSON.parse(await readFile(output, "utf8")) as SyntheticClip[])
    : [];
  const byId = new Map(saved.map((c) => [c.id, JSON.stringify(c)]));
  clips.forEach((c, i) => byId.set(c.id, encoded[i]!));
  const lines = all.flatMap((c) => byId.get(c.id) ?? []);
  await mkdir(FIXTURES, { recursive: true });
  await writeFile(output, `[\n${lines.join(",\n")}\n]\n`);
  console.log(`저장: ${output}`);
} finally {
  await lab.close();
}
