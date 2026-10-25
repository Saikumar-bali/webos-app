import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

type ValidationResult = { url?: string; code?: string };

type Storage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

type LauncherCoreModule = {
  validateConfig: (config: unknown) => ValidationResult;
  readCache: (storage: Storage) => { url: string } | null;
  writeCache: (storage: Storage, url: string) => void;
  MESSAGES: Record<string, string>;
};

const source = readFileSync(
  new URL('../../../webos/hosted-launcher-template/launcher-core.js', import.meta.url),
  'utf8'
);

function loadCore(): LauncherCoreModule {
  const sandbox: { URL: typeof URL; LauncherCore?: LauncherCoreModule } = { URL };
  runInNewContext(source, sandbox);
  if (!sandbox.LauncherCore) {
    throw new Error('launcher-core.js did not define LauncherCore');
  }
  return sandbox.LauncherCore;
}

const core = loadCore();
const config = (websiteUrl: unknown) => ({ schemaVersion: 1, websiteUrl });

describe('launcher-core validateConfig', () => {
  it('accepts https and returns the normalised URL', () => {
    expect(core.validateConfig(config('https://aagaam.in/'))).toEqual({ url: 'https://aagaam.in/' });
  });

  it('accepts plain http', () => {
    expect(core.validateConfig(config('http://aagaam.in'))).toEqual({ url: 'http://aagaam.in/' });
  });

  it('accepts any host, including a private address', () => {
    expect(core.validateConfig(config('http://192.168.81.100:8899/probe.html?site=b'))).toEqual({
      url: 'http://192.168.81.100:8899/probe.html?site=b'
    });
  });

  it('rejects a non-object', () => {
    expect(core.validateConfig(null)).toEqual({ code: 'E01' });
    expect(core.validateConfig('config')).toEqual({ code: 'E01' });
  });

  it('rejects an unsupported schema version', () => {
    expect(core.validateConfig({ schemaVersion: 2, websiteUrl: 'https://aagaam.in/' })).toEqual({
      code: 'E02'
    });
  });

  it('rejects a missing or non-string websiteUrl', () => {
    expect(core.validateConfig({ schemaVersion: 1 })).toEqual({ code: 'E03' });
    expect(core.validateConfig({ schemaVersion: 1, websiteUrl: 42 })).toEqual({ code: 'E03' });
  });

  it('rejects a string that is not a URL', () => {
    expect(core.validateConfig(config('not a url'))).toEqual({ code: 'E03' });
  });

  it('rejects a non-http scheme', () => {
    expect(core.validateConfig(config('ftp://aagaam.in'))).toEqual({ code: 'E04' });
    expect(core.validateConfig(config('javascript:alert(1)'))).toEqual({ code: 'E04' });
  });

  it('has a message for every code it can return', () => {
    for (const code of ['E01', 'E02', 'E03', 'E04', 'E10', 'E11', 'E12']) {
      expect(core.MESSAGES[code]).toBeTypeOf('string');
    }
  });
});

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    }
  };
}

describe('launcher-core cache', () => {
  it('returns null when nothing is cached', () => {
    expect(core.readCache(memoryStorage())).toBeNull();
  });

  it('round-trips a URL written by a previous launch', () => {
    const storage = memoryStorage();
    core.writeCache(storage, 'https://aagaam.in/store');
    expect(core.readCache(storage)).toEqual({ url: 'https://aagaam.in/store' });
  });

  it('ignores corrupt cache content', () => {
    const storage = memoryStorage();
    storage.setItem('launcher.lastGood', 'not json');
    expect(core.readCache(storage)).toBeNull();
  });

  it('refuses a cached value that is not http(s)', () => {
    const storage = memoryStorage();
    storage.setItem('launcher.lastGood', JSON.stringify({ url: 'ftp://aagaam.in' }));
    expect(core.readCache(storage)).toBeNull();
  });

  it('survives storage that throws', () => {
    const broken: Storage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      }
    };
    expect(core.readCache(broken)).toBeNull();
    expect(() => core.writeCache(broken, 'https://aagaam.in/')).not.toThrow();
  });
});
