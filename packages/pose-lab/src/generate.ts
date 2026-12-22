/**
 * 가상 촬영 실행: `pnpm --filter @repo/pose-lab generate <운동> [이름 일부]`
 * 사람 모델이 정해진 동작을 하는 모습을 그리고, 앱과 같은 모델로 관절점을 뽑아
 * core의 회귀 테스트 데이터로 저장한다. 이름을 주면 그 동작만 다시 찍어 바꿔 넣는다.
 */
import { createReadStream, existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { availableParallelism } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import type { ExerciseId } from "@repo/core";
import type { SyntheticClip } from "@repo/core/synthetic";
import { downloadAssets } from "./assets";
import { listClips } from "./clips";
import { encodeClip } from "./encode";
import { MOTIONS } from "./motions";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(root, ".cache");
const STILLS = join(root, "out");
const FIXTURES = join(root, "../core/src/__fixtures__/synthetic");
const wasm = join(
  dirname(createRequire(import.meta.url).resolve("@mediapipe/tasks-vision")),
  "wasm",
);

/** 동시에 찍는 창의 수 */
const WINDOWS = Math.max(1, Math.min(4, availableParallelism() - 1));

const TYPES: Record<string, string> = {
  ".js": "text/javascript",
  ".html": "text/html",
  ".wasm": "application/wasm",
};

/** 화면 코드와 모델 파일을 내주는 로컬 서버 */
async function serve(script: string) {
  const server = createServer((req, res) => {
    const path = new URL(req.url!, "http://localhost").pathname;
    const type = TYPES[extname(path)] ?? "application/octet-stream";
    if (path === "/") {
      res.setHeader("content-type", "text/html");
      res.end(
        `<canvas></canvas><script type="module" src="/main.js"></script>`,
      );
      return;
    }
    res.setHeader("content-type", type);
    if (path === "/main.js") {
      res.end(script);
      return;
    }
    const file = path.startsWith("/assets/")
      ? join(CACHE, path.slice("/assets/".length))
      : join(wasm, path.slice("/wasm/".length));
    if (!existsSync(file)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    createReadStream(file).pipe(res);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return server;
}

const [exercise = "", filter] = process.argv.slice(2);
if (!Object.hasOwn(MOTIONS, exercise)) {
  console.error(`운동을 골라 주세요: ${Object.keys(MOTIONS).join(", ")}`);
  process.exit(1);
}
const output = join(FIXTURES, `${exercise}.json`);
const all = listClips(exercise as ExerciseId);
const clips = all.filter((c) => !filter || c.id.includes(filter));

await downloadAssets(CACHE);
const bundle = await build({
  entryPoints: [join(root, "src/page/main.ts")],
  bundle: true,
  write: false,
  format: "esm",
  target: "es2022",
});
const server = await serve(bundle.outputFiles[0]!.text);
// 따로 브라우저를 받지 않고 설치된 크롬을 쓴다
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
});
try {
  await mkdir(STILLS, { recursive: true });
  const encoded: string[] = [];
  const queue = [...clips.entries()];
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

  /** 창 하나가 남은 동작을 하나씩 가져가 찍는다 */
  const shoot = async () => {
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.error(e));
    await page.goto(url);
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
      const { shin, thigh, trunk, kneePastToe } = recording.truth;
      console.log(
        `${i + 1}/${clips.length} ${clip.id} 정강이 ${shin.toFixed(0)}° 허벅지 ${thigh.toFixed(0)}° 상체 ${trunk.toFixed(0)}° 무릎-발끝 ${kneePastToe.toFixed(2)} 놓친 프레임 ${recording.missed}`,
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
  await browser.close();
  server.close();
}
