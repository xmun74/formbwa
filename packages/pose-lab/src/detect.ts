import { readFile } from "node:fs/promises";
import type {} from "./page/detect";
import { openLab } from "./lab";

/** 화면 크기에 대한 비율 (0~1). 순서는 MediaPipe의 관절 번호다 */
export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

/** PNG 사진 한 장에서 사람의 관절을 찾는다. 못 찾으면 null */
export async function detectPose(file: string): Promise<Landmark[] | null> {
  const url = `data:image/png;base64,${await readFile(file, "base64")}`;
  const lab = await openLab("detect");
  try {
    const page = await lab.newPage();
    await page.waitForFunction(() => "detect" in window);
    return await page.evaluate((u) => window.detect(u), url);
  } finally {
    await lab.close();
  }
}
