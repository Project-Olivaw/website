/** Serves the built site the way a host does: compressed, with long caching for files that carry a hash in their name. */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg',
};
/** What hosts compress. The models have been compressed already. */
const PACKED = new Set(['.html', '.js', '.css', '.json', '.xml', '.txt', '.svg', '.wasm']);

export const small = (bytes: Uint8Array): Buffer => brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });

export async function serve(folder: string, port = 0): Promise<{ url: string; server: Server }> {
  const ready = new Map<string, Buffer>();
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url!, 'http://x').pathname);
    let file = join(folder, normalize(path));
    if (path.endsWith('/')) file = join(file, 'index.html');
    let status = 200;
    if (!file.startsWith(folder) || !existsSync(file) || statSync(file).isDirectory()) [file, status] = [join(folder, '404.html'), 404];
    const type = extname(file);
    const head: Record<string, string | number> = { 'content-type': TYPES[type] ?? 'application/octet-stream', 'cache-control': path.startsWith('/_astro/') ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (PACKED.has(type) && request.headers['accept-encoding']?.includes('br')) {
      // The time is part of the name, so that a new build is seen at once.
      const name = `${file} ${statSync(file).mtimeMs}`;
      if (!ready.has(name)) ready.set(name, small(await readFile(file)));
      response.writeHead(status, { ...head, 'content-encoding': 'br', 'content-length': ready.get(name)!.length }).end(ready.get(name));
      return;
    }
    const { size } = statSync(file);
    const part = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? '');
    if (part) {
      const [from, to] = [Number(part[1]), part[2] ? Number(part[2]) : size - 1];
      response.writeHead(206, { ...head, 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1 });
      createReadStream(file, { start: from, end: to }).pipe(response);
      return;
    }
    response.writeHead(status, { ...head, 'accept-ranges': 'bytes', 'content-length': size });
    createReadStream(file).pipe(response);
  });
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

if (import.meta.main) {
  const { url } = await serve(join(import.meta.dirname, '../../dist'), 4400);
  console.log(`The built site: ${url}`);
}
