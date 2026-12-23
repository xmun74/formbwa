/** 사진 한 장에서 사람의 관절을 찾는다 */
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

const landmarker = await PoseLandmarker.createFromOptions(
  await FilesetResolver.forVisionTasks("/wasm"),
  {
    baseOptions: { modelAssetPath: "/assets/pose.task", delegate: "CPU" },
    runningMode: "IMAGE",
    numPoses: 1,
  },
);

async function detect(imageUrl: string) {
  const image = new Image();
  image.src = imageUrl;
  await image.decode();
  return landmarker.detect(image).landmarks[0] ?? null;
}

declare global {
  interface Window {
    detect: typeof detect;
  }
}
window.detect = detect;
