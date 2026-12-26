import { decode } from './model';

self.onmessage = async ({ data: url }: MessageEvent<string>) => {
  try {
    const reply = await fetch(url);
    if (!reply.ok || !reply.body) throw new Error(`${url}: ${reply.status}`);
    const file = await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const model = decode(file);
    self.postMessage({ model }, { transfer: [model.corners] });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
