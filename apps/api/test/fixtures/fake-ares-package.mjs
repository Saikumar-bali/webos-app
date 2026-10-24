import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , appDir, flag, outDir] = process.argv;

if (flag !== '-o' || !appDir || !outDir) {
  console.error('fake packager: expected <appDir> -o <outDir>');
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'com.test.app_1.0.0_all.ipk'), 'FAKE-IPK-BYTES');
