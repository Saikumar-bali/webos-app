import { describe, expect, it } from 'vitest';
import { LauncherConfigSchema } from '../src/index';

const valid = {
  schemaVersion: 1,
  projectKey: 'phase0-public-key',
  configVersion: 1,
  websiteUrl: 'https://aagaam.in/',
  issuedAt: '2026-10-24T00:00:00Z'
};

describe('LauncherConfigSchema', () => {
  it('accepts a valid https config', () => {
    expect(LauncherConfigSchema.safeParse(valid).success).toBe(true);
  });

  it('accepts http, because any site is allowed', () => {
    const result = LauncherConfigSchema.safeParse({ ...valid, websiteUrl: 'http://aagaam.in' });
    expect(result.success).toBe(true);
  });

  it('accepts a private IP host with a port', () => {
    const result = LauncherConfigSchema.safeParse({
      ...valid,
      websiteUrl: 'http://192.168.81.100:8899/probe.html?site=a'
    });
    expect(result.success).toBe(true);
  });

  it('rejects a non-http scheme', () => {
    const result = LauncherConfigSchema.safeParse({ ...valid, websiteUrl: 'ftp://aagaam.in' });
    expect(result.success).toBe(false);
  });

  it('rejects a string that is not a URL', () => {
    const result = LauncherConfigSchema.safeParse({ ...valid, websiteUrl: 'not a url' });
    expect(result.success).toBe(false);
  });

  it('rejects an unsupported schema version', () => {
    const result = LauncherConfigSchema.safeParse({ ...valid, schemaVersion: 2 });
    expect(result.success).toBe(false);
  });

  it('rejects an unparseable issuedAt', () => {
    const result = LauncherConfigSchema.safeParse({ ...valid, issuedAt: 'yesterday' });
    expect(result.success).toBe(false);
  });

  it('rejects a missing project key', () => {
    const withoutKey = {
      schemaVersion: valid.schemaVersion,
      configVersion: valid.configVersion,
      websiteUrl: valid.websiteUrl,
      issuedAt: valid.issuedAt
    };
    expect(LauncherConfigSchema.safeParse(withoutKey).success).toBe(false);
  });
});
