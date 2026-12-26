import type { Model } from './model';

const loaded = new Map<string, Promise<Model>>();

/** Fetches and unpacks a model in a worker, once for each address. */
export function load(url: string): Promise<Model> {
  let model = loaded.get(url);
  if (!model) {
    model = new Promise((done, fail) => {
      const worker = new Worker(new URL('./decode.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<{ model?: Model; error?: string }>) => {
        worker.terminate();
        if (data.model) done(data.model);
        else fail(new Error(data.error));
      };
      worker.onerror = (event) => fail(new Error(event.message));
      worker.postMessage(new URL(url, location.href).href);
    });
    loaded.set(url, model);
  }
  return model;
}
