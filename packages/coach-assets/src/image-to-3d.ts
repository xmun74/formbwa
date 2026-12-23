/**
 * 캐릭터 그림 → 뼈대 없는 3D 모델. 허깅페이스에 공개된 TRELLIS.2(MIT)를 무료 할당량으로 쓴다.
 * 로그인하지 않으면 하루 2분, 무료 계정의 `HF_TOKEN`이 있으면 하루 5분까지 쓸 수 있다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Client } from "@gradio/client";

const SPACE = "microsoft/TRELLIS.2";
/** 같은 그림이면 같은 모델이 나오게 고정한다 */
const SEED = 0;

interface RemoteFile {
  url: string;
}

const isFile = (v: unknown): v is RemoteFile =>
  typeof (v as RemoteFile | null)?.url === "string";

export async function imageToModel(
  image: string,
  output: string,
): Promise<void> {
  const token = process.env.HF_TOKEN as `hf_${string}` | undefined;
  const space = await Client.connect(SPACE, token ? { token } : {});
  try {
    await space.predict("/start_session", {});
    const picture = new Blob([new Uint8Array(readFileSync(image))], {
      type: "image/png",
    });
    const cut = await space.predict<unknown[]>("/preprocess_image", {
      input: picture,
    });
    await space.predict("/image_to_3d", {
      image: cut.data[0],
      seed: SEED,
      resolution: "1024",
      ss_guidance_strength: 7.5,
      ss_guidance_rescale: 0.7,
      ss_sampling_steps: 12,
      ss_rescale_t: 5,
      shape_slat_guidance_strength: 7.5,
      shape_slat_guidance_rescale: 0.5,
      shape_slat_sampling_steps: 12,
      shape_slat_rescale_t: 3,
      tex_slat_guidance_strength: 1,
      tex_slat_guidance_rescale: 0,
      tex_slat_sampling_steps: 12,
      tex_slat_rescale_t: 3,
    });
    // 만든 모델은 서버가 접속마다 기억하므로 다시 넘기지 않는다
    const { data } = await space.predict<unknown[]>("/extract_glb", {
      decimation_target: 100_000,
      texture_size: 2048,
    });
    const file = data.find(isFile);
    if (!file) throw new Error("3D 모델 파일을 받지 못함");
    const response = await fetch(file.url, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error(`내려받기 실패: ${response.status}`);
    writeFileSync(output, Buffer.from(await response.arrayBuffer()));
  } finally {
    space.close();
  }
}
