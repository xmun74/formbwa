# 운동 추가하기

운동 하나는 **판정 설정 · 동작 숫자 · 코치 멘트** 세 가지를 적으면 된다. 촬영, 모션 파일, 캐릭터별 작업은 필요 없다. 캐릭터가 늘어도 다시 적지 않는다.

예시는 런지(`lunge`)를 참고한다.

| 순서 | 파일                                                  | 적는 것                                              |
| ---- | ----------------------------------------------------- | ---------------------------------------------------- |
| 1    | `packages/core/src/exercises/<운동>.ts`               | 횟수를 세는 관절, 자세 값, 결함 기준과 근거          |
| 2    | `packages/pose-lab/src/motions/<운동>.ts`             | 정상·실패·다른 동작의 각도와 정답, 코치 시범(`demo`) |
| 3    | `apps/web/src/views/workout/model/mnemonics.ts`       | 코치마다 자세 설명과 결함별 멘트                     |
| 4    | `packages/core/src/synthetic.test.ts`                 | 가상 촬영본 파일 한 줄                               |
| 5    | `apps/web/src/views/exercise-list/model/exercises.ts` | 목록에 없는 운동이면 이름과 그림                     |

1과 2는 각 폴더의 `index.ts`에도 한 줄씩 등록한다. 등록하면 운동 목록에서 바로 고를 수 있게 된다.

그다음 한 번 실행한다.

```bash
pnpm make-exercise <운동>
```

- 가상 촬영본(관절점과 정답)을 만들어 `packages/core/src/__fixtures__/synthetic/<운동>.json`에 저장한다
- 모든 캐릭터의 시범 영상을 만들어 `apps/web/public/coach-3d/`에 저장한다. 바뀐 것만 다시 만든다

필요한 것: 크롬, Blender, ffmpeg, 캐릭터 원본(`3d-assets/characters/`). 다른 경로는 `CHROME_PATH`, `BLENDER`, `ASSETS_DIR`로 정한다. 영상 하나에 드는 돈은 없다.

## 빠뜨린 것 찾기

- `pnpm check-types`: 등록한 운동에 동작 정의나 멘트가 없으면 실패한다
- `pnpm turbo test`: 촬영본이나 시범 영상이 없거나, 동작을 고치고 영상을 다시 만들지 않았거나, 정답과 다르게 판정하면 실패한다

## 기준값을 정하는 순서

1. 문헌에서 정상 범위를 찾아 설정에 근거와 함께 적는다
2. 정상 자세는 사람마다 다른 범위를 넓게, 실패 자세는 뚜렷하게 적는다. 정답은 판정 결과를 보고 고치지 않는다
3. `tune` 촬영본으로 기준값을 맞추고, `check` 촬영본(다른 체형)으로는 확인만 한다
4. 마지막에 웹캠으로 직접 해 본다. 가상 촬영본에는 실제 옷, 조명, 흔들림이 없다

## 동작을 숫자로 적기

길이는 다리 길이에 대한 비율, 각도는 도로 적는다 (`packages/pose-lab/src/pose.ts`). `pnpm --filter @repo/pose-lab generate <운동> <이름 일부>`를 실행하면 그 동작만 다시 찍어 바꿔 넣고, `packages/pose-lab/out`에 화면을 남겨 자세를 눈으로 확인할 수 있다.

지금은 서서 하는 운동만 적을 수 있다. 플랭크처럼 손을 짚거나 누워서 하는 운동은 자세 형식부터 넓혀야 한다.

## 음성

교정 음성은 운동마다 따로 찾는다. 새 운동의 음성을 만들기 전에는 브라우저 음성이 대신 읽는다. 만들려면 `TYPECAST_API_KEY`를 넣고 `apps/web/scripts/gen-coach-audio.ts`를 실행한다. 이미 있는 파일은 다시 만들지 않는다.
