import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type CreateProjectBody } from '../src/server';

const fakeCli = new URL('./fixtures/fake-ares-package.mjs', import.meta.url).pathname.replace(/^\//, '');
const servers: Awaited<ReturnType<typeof createServer>>[] = [];

async function makeServer() {
  const dataDir = await mkdtemp(join(tmpdir(), 'webos-api-'));
  const server = await createServer({ dataDir, configBaseUrl: 'https://config.test', cliScript: fakeCli });
  servers.push(server);
  return server;
}

const project: CreateProjectBody = {
  name: 'Aagaam',
  appId: 'com.aagaam.tv',
  appTitle: 'Aagaam',
  websiteUrl: 'https://aagaam.in/'
};

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('projects', () => {
  it('creates a project with an active config', async () => {
    const server = await makeServer();
    const res = await server.inject({ method: 'POST', url: '/api/v1/projects', payload: project });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.appId).toBe('com.aagaam.tv');
    expect(body.configs).toHaveLength(1);
    expect(body.projectKey).toMatch(/^[0-9a-f]{24}$/);
  });

  it('accepts any host, including plain http', async () => {
    const server = await makeServer();
    const res = await server.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: { ...project, appId: 'com.other.tv', websiteUrl: 'http://192.168.1.5:8080/' }
    });
    expect(res.statusCode).toBe(201);
  });

  it('rejects a non-http scheme', async () => {
    const server = await makeServer();
    const res = await server.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: { ...project, appId: 'com.ftp.tv', websiteUrl: 'ftp://example.com' }
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects a duplicate app id', async () => {
    const server = await makeServer();
    await server.inject({ method: 'POST', url: '/api/v1/projects', payload: project });
    const res = await server.inject({ method: 'POST', url: '/api/v1/projects', payload: project });
    expect(res.statusCode).toBe(409);
  });
});

describe('launcher config', () => {
  it('serves the active config by project key', async () => {
    const server = await makeServer();
    const created = (await server.inject({ method: 'POST', url: '/api/v1/projects', payload: project })).json();

    const res = await server.inject({ url: `/api/v1/launcher-config/${created.projectKey}` });

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.json()).toMatchObject({
      schemaVersion: 1,
      projectKey: created.projectKey,
      configVersion: 1,
      websiteUrl: 'https://aagaam.in/'
    });
  });

  it('404s for an unknown project key', async () => {
    const server = await makeServer();
    const res = await server.inject({ url: '/api/v1/launcher-config/does-not-exist' });
    expect(res.statusCode).toBe(404);
  });

  it('follows a URL change to a new active version', async () => {
    const server = await makeServer();
    const created = (await server.inject({ method: 'POST', url: '/api/v1/projects', payload: project })).json();

    await server.inject({
      method: 'POST',
      url: `/api/v1/projects/${created.id}/configurations`,
      payload: { websiteUrl: 'https://example.org/' }
    });

    const res = await server.inject({ url: `/api/v1/launcher-config/${created.projectKey}` });
    expect(res.json()).toMatchObject({ configVersion: 2, websiteUrl: 'https://example.org/' });
  });
});

describe('builds', () => {
  it('builds an artifact and serves it back', async () => {
    const server = await makeServer();
    const created = (await server.inject({ method: 'POST', url: '/api/v1/projects', payload: project })).json();

    const buildRes = await server.inject({ method: 'POST', url: `/api/v1/projects/${created.id}/builds` });
    expect(buildRes.statusCode).toBe(201);

    const build = buildRes.json();
    expect(build.state).toBe('completed');
    expect(build.artifactSizeBytes).toBeGreaterThan(0);
    expect(build.sha256).toMatch(/^[0-9a-f]{64}$/);

    const download = await server.inject({ url: `/api/v1/builds/${build.id}/artifact` });
    expect(download.statusCode).toBe(200);
    expect(download.headers['content-disposition']).toContain('.ipk');
    expect(download.rawPayload.toString()).toBe('FAKE-IPK-BYTES');
  });

  it('records a failed build instead of throwing', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'webos-api-'));
    const server = await createServer({
      dataDir,
      configBaseUrl: 'https://config.test',
      cliScript: join(dataDir, 'missing-cli.mjs')
    });
    servers.push(server);

    const created = (await server.inject({ method: 'POST', url: '/api/v1/projects', payload: project })).json();
    const res = await server.inject({ method: 'POST', url: `/api/v1/projects/${created.id}/builds` });

    expect(res.statusCode).toBe(500);
    expect(res.json().state).toBe('failed');
    expect(res.json().errorCode).toBe('PACKAGE_FAILED');
  });
});

describe('dashboard', () => {
  it('serves the page', async () => {
    const server = await makeServer();
    const res = await server.inject({ url: '/' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(await readFile(new URL('../public/index.html', import.meta.url), 'utf8')).toContain('Website');
  });
});
