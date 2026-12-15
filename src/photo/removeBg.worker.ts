/// <reference lib="webworker" />
// Quita el fondo en una hebra aparte. Los pesos se sirven desde public/imgly (scripts/fetch-models.mjs).
import { removeBackground } from '@imgly/background-removal';
import type { WorkerIn, WorkerOut } from './removeBg.messages';

const post = (msg: WorkerOut) => self.postMessage(msg);

self.onmessage = async (event: MessageEvent<WorkerIn>) => {
  const { photo, publicPath } = event.data;
  try {
    const blob = await removeBackground(photo, {
      publicPath,
      model: 'isnet_fp16',
      device: 'cpu',
      output: { format: 'image/webp', quality: 0.85 },
      progress: (key: string) => post({ progress: key }),
    });
    post({ ok: true, blob });
  } catch (error) {
    post({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
