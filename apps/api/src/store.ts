import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export type ConfigVersion = {
  id: string;
  versionNumber: number;
  websiteUrl: string;
  createdAt: string;
};

export type Project = {
  id: string;
  projectKey: string;
  name: string;
  appId: string;
  appTitle: string;
  createdAt: string;
  activeConfigVersionId: string;
  configs: ConfigVersion[];
};

export type Build = {
  id: string;
  projectId: string;
  state: 'completed' | 'failed';
  cliVersion: string;
  artifactPath?: string;
  artifactSizeBytes?: number;
  sha256?: string;
  errorCode?: string;
  createdAt: string;
};

export type Database = {
  projects: Project[];
  builds: Build[];
};

const EMPTY: Database = { projects: [], builds: [] };

export class Store {
  constructor(private readonly filePath: string) {}

  async load(): Promise<Database> {
    try {
      return JSON.parse(await readFile(this.filePath, 'utf8')) as Database;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return structuredClone(EMPTY);
      }
      throw error;
    }
  }

  async save(db: Database): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temp = join(dirname(this.filePath), `.${randomUUID()}.tmp`);
    await writeFile(temp, `${JSON.stringify(db, null, 2)}\n`);
    await rename(temp, this.filePath);
  }
}

export function newProjectKey(): string {
  return randomBytes(12).toString('hex');
}
