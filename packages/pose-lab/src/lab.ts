/** 화면 코드를 설치된 크롬에서 돌린다. 앱과 같은 모델을 같은 방식으로 쓰기 위해서다 */
import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium, type Page } from "playwright-core";
import { downloadAssets } from "./assets";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(root, ".cache");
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

export interface Lab {
  newPage: () => Promise<Page>;
  close: () => Promise<void>;
}

/** @param entry `src/page`에 있는 화면 코드 이름 */
export async function openLab(entry: string): Promise<Lab> {
  await downloadAssets(CACHE);
  const bundle = await build({
    entryPoints: [join(root, `src/page/${entry}.ts`)],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
  });
  const server = await serve(bundle.outputFiles[0]!.text);
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  // 따로 브라우저를 받지 않고 설치된 크롬을 쓴다
  const browser = await chromium.launch({
    args: ["--enable-unsafe-swiftshader"],
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: "chrome" }),
  });
  return {
    newPage: async () => {
      const page = await browser.newPage();
      page.on("pageerror", (e) => console.error(e));
      await page.goto(url);
      return page;
    },
    close: async () => {
      await browser.close();
      server.close();
    },
  };
}
