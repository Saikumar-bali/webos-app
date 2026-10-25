import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.PORT ?? 8899);
const ROOT = process.env.ROOT
  ? pathToFileURL(join(process.cwd(), process.env.ROOT) + '/')
  : new URL('../docs/phase0-fixtures/', import.meta.url);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

const HEADERS = {
  'access-control-allow-origin': '*',
  'cache-control': 'no-store'
};

createServer(async (req, res) => {
  const requested = req.url;
  const path = requested.split('?')[0];

  if (path.includes('..')) {
    res.writeHead(400, HEADERS).end('bad path');
    return;
  }

  const candidates = path === '/' ? ['/index.html', '/probe.html'] : [path];

  for (const candidate of candidates) {
    try {
      const body = await readFile(new URL('.' + candidate, ROOT));
      const ext = candidate.slice(candidate.lastIndexOf('.'));
      res.writeHead(200, { ...HEADERS, 'content-type': TYPES[ext] ?? 'application/octet-stream' });
      res.end(body);
      console.log(`${new Date().toISOString()} ${req.method} ${requested} 200`);
      return;
    } catch {
      continue;
    }
  }

  res.writeHead(404, HEADERS).end('not found');
  console.log(`${new Date().toISOString()} ${req.method} ${requested} 404`);
}).listen(PORT, '0.0.0.0', () => {
  for (const iface of Object.values(networkInterfaces())) {
    for (const addr of iface ?? []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        console.log(`lan  http://${addr.address}:${PORT}/`);
        console.log(`cfg  http://${addr.address}:${PORT}/config.json`);
      }
    }
  }
});
