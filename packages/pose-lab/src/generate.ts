/**
 * 가상 촬영 실행: `pnpm --filter @repo/pose-lab generate [이름 일부]`
 * 사람 모델이 정해진 동작을 하는 모습을 그리고, 앱과 같은 모델로 관절점을 뽑아
 * core의 회귀 테스트 데이터로 저장한다. 이름을 주면 그 동작만 찍고 저장하지 않는다.
 */
import { createReadStream, existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { downloadAssets } from "./assets";
import { listClips } from "./clips";
import { encodeClip } from "./encode";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(root, ".cache");
const STILLS = join(root, "out");
const OUTPUT = join(root, "../core/src/__fixtures__/synthetic/squat.json");
const wasm = join(
  dirname(createRequire(import.meta.url).resolve("@mediapipe/tasks-vision")),
  "wasm",
);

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

const filter = process.argv[2];
const clips = listClips().filter((c) => !filter || c.id.includes(filter));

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
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e));
  await page.goto(
    `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
  );
  await page.waitForFunction(() => "record" in window);
  await mkdir(STILLS, { recursive: true });

  const encoded: string[] = [];
  for (const [i, clip] of clips.entries()) {
    const { still, ...recording } = await page.evaluate(
      (c) => window.record(c),
      clip,
    );
    await writeFile(
      join(STILLS, `${clip.id.replaceAll("/", "_")}.jpg`),
      Buffer.from(still.split(",")[1]!, "base64"),
    );
    encoded.push(JSON.stringify(encodeClip(clip, recording)));
    const { shin, thigh, trunk, kneePastToe } = recording.truth;
    console.log(
      `${i + 1}/${clips.length} ${clip.id} 정강이 ${shin.toFixed(0)}° 허벅지 ${thigh.toFixed(0)}° 상체 ${trunk.toFixed(0)}° 무릎-발끝 ${kneePastToe.toFixed(2)} 놓친 프레임 ${recording.missed}`,
    );
  }
  if (!filter) {
    await mkdir(dirname(OUTPUT), { recursive: true });
    await writeFile(OUTPUT, `[\n${encoded.join(",\n")}\n]\n`);
    console.log(`저장: ${OUTPUT}`);
  }
} finally {
  await browser.close();
  server.close();
}
