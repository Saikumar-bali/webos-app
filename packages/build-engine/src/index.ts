import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

const TEMPLATE_DIR = new URL('../../../webos/hosted-launcher-template/', import.meta.url);
const CONFIG_PLACEHOLDER = 'https://REPLACE-ME.example/config.json';

export type BuildInput = {
  appId: string;
  title: string;
  version: string;
  configUrl: string;
};

export type BuildOutput = {
  ipkPath: string;
  sha256: string;
  sizeBytes: number;
};

export type BuildOptions = {
  cliScript?: string;
  outDir?: string;
};

export function resolvePackager(): string {
  const pkgPath = require.resolve('@webos-tools/cli/package.json');
  return join(dirname(pkgPath), 'bin', 'ares-package.js');
}

function runNode(script: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { cwd, shell: false });

    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`packager exited with ${code}: ${stderr.trim()}`));
    });
  });
}

export async function renderTemplate(input: BuildInput, targetDir: string): Promise<void> {
  await cp(TEMPLATE_DIR, targetDir, { recursive: true });

  const appinfoPath = join(targetDir, 'appinfo.json');
  const appinfo = JSON.parse(await readFile(appinfoPath, 'utf8')) as Record<string, unknown>;
  appinfo.id = input.appId;
  appinfo.title = input.title;
  appinfo.version = input.version;
  await writeFile(appinfoPath, `${JSON.stringify(appinfo, null, 2)}\n`);

  const indexPath = join(targetDir, 'index.html');
  const index = await readFile(indexPath, 'utf8');
  if (!index.includes(CONFIG_PLACEHOLDER)) {
    throw new Error('launcher template is missing the config placeholder');
  }
  await writeFile(indexPath, index.replace(CONFIG_PLACEHOLDER, input.configUrl));
}

export async function buildIpk(input: BuildInput, options: BuildOptions = {}): Promise<BuildOutput> {
  const cliScript = options.cliScript ?? resolvePackager();
  const workspace = await mkdtemp(join(tmpdir(), 'webos-build-'));
  const appDir = join(workspace, 'app');
  const outDir = options.outDir ?? join(workspace, 'out');

  try {
    await renderTemplate(input, appDir);
    await runNode(cliScript, [appDir, '-o', outDir], workspace);

    const [artifact] = (await readdir(outDir)).filter((name) => name.endsWith('.ipk'));
    if (!artifact) throw new Error('packager produced no ipk');

    const ipkPath = join(outDir, artifact);
    const bytes = await readFile(ipkPath);

    return {
      ipkPath,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      sizeBytes: bytes.byteLength
    };
  } finally {
    await rm(appDir, { recursive: true, force: true });
    if (!options.outDir) {
      await rm(outDir, { recursive: true, force: true });
    }
    await rm(workspace, { recursive: true, force: true });
  }
}
