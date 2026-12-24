// Serves site/ under /process-flow/, the way GitHub Pages will.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const root = resolve('site');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webp': 'image/webp', '.woff2': 'font/woff2', '.zip': 'application/zip', '.txt': 'text/plain; charset=utf-8' };

export function serve(port = 8080) {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    let file = normalize(join(root, path.replace(/^\/process-flow/, '')));
    try {
      if (!path.startsWith('/process-flow/') || !(file + sep).startsWith(root + sep)) throw new Error('outside');
      if (statSync(file).isDirectory()) file = join(file, 'index.html');
      const size = statSync(file).size;
      const type = types[extname(file)] ?? 'application/octet-stream';
      // Browsers ask for a video in parts.
      const part = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
      const start = part ? Number(part[1]) : 0;
      const end = Math.min(part?.[2] ? Number(part[2]) : size - 1, size - 1);
      response.writeHead(part ? 206 : 200, { 'content-type': type, 'content-length': end - start + 1, 'accept-ranges': 'bytes', ...(part && { 'content-range': `bytes ${start}-${end}/${size}` }) });
      createReadStream(file, { start, end }).pipe(response);
    } catch {
      response.writeHead(404).end('Not found. Open /process-flow/');
    }
  });
  return new Promise((done) => server.listen(port, () => done(server)));
}

if (import.meta.filename === process.argv[1]) {
  await serve(Number(process.env.PORT) || 8080);
  console.log(`http://localhost:${Number(process.env.PORT) || 8080}/process-flow/`);
}
