import { fileURLToPath } from 'node:url';
import { createServer } from './server';

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '0.0.0.0';
const dataDir = process.env.DATA_DIR ?? fileURLToPath(new URL('../data/', import.meta.url));
const configBaseUrl = process.env.CONFIG_BASE_URL ?? `http://localhost:${port}`;

const app = await createServer({ dataDir, configBaseUrl });
await app.listen({ host, port });
console.log(`dashboard ${configBaseUrl}`);
