import url from './mapper.wasm?url';
import { Mapper, type Step } from './mapper';

export type Ask = { size: number; cell: number } | { scan: Float32Array };
export type Answer = Step & { ms: number };

let mapper: Promise<Mapper> | undefined;

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  if ('size' in data) {
    mapper = fetch(url).then(async (r) => Mapper.from(await r.arrayBuffer(), data.size, data.cell));
    await mapper;
    self.postMessage('ready');
    return;
  }
  const began = performance.now();
  const step = (await mapper)?.step(data.scan);
  if (step) self.postMessage({ ...step, ms: performance.now() - began } satisfies Answer, { transfer: step.map ? [step.map.buffer] : [] });
};
