import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';

const PORT = Number(process.env.PORT ?? 8899);
const ROOT = new URL('../docs/phase0-fixtures/', import.meta.url);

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
  const path = requested === '/' ? '/probe.html' : requested.split('?')[0];

  if (path.includes('..')) {
    res.writeHead(400, HEADERS).end('bad path');
    return;
  }

  try {
    const body = await readFile(new URL('.' + path, ROOT));
    const ext = path.slice(path.lastIndexOf('.'));
    res.writeHead(200, { ...HEADERS, 'content-type': TYPES[ext] ?? 'application/octet-stream' });
    res.end(body);
    console.log(`${new Date().toISOString()} ${req.method} ${requested} 200`);
  } catch {
    res.writeHead(404, HEADERS).end('not found');
    console.log(`${new Date().toISOString()} ${req.method} ${requested} 404`);
  }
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
