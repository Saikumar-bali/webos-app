import { randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { buildIpk } from '@website-to-webos/build-engine';
import { LauncherConfigSchema, LAUNCHER_SCHEMA_VERSION, isHttpUrl } from '@website-to-webos/contracts';
import { Store, newProjectKey, type ConfigVersion, type Project } from './store';

const APP_ID = /^[a-z][a-z0-9]*(\.[a-z0-9-]+)+$/;

export type ServerOptions = {
  dataDir: string;
  configBaseUrl: string;
  cliScript?: string;
  cliVersion?: string;
};

export type CreateProjectBody = {
  name: string;
  appId: string;
  appTitle: string;
  websiteUrl: string;
};

function badRequest(message: string): { error: string } {
  return { error: message };
}

export async function createServer(options: ServerOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const store = new Store(join(options.dataDir, 'db.json'));
  const artifactsDir = join(options.dataDir, 'artifacts');
  const cliVersion = options.cliVersion ?? '3.2.6';

  await mkdir(artifactsDir, { recursive: true });

  app.get('/', async (_request, reply) => {
    const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
    return reply.type('text/html; charset=utf-8').send(html);
  });

  app.get<{ Params: { projectKey: string } }>(
    '/api/v1/launcher-config/:projectKey',
    async (request, reply) => {
      const db = await store.load();
      const project = db.projects.find((item) => item.projectKey === request.params.projectKey);
      if (!project) return reply.code(404).send(badRequest('unknown project key'));

      const config = project.configs.find((item) => item.id === project.activeConfigVersionId);
      if (!config) return reply.code(500).send(badRequest('project has no active config'));

      const payload = LauncherConfigSchema.parse({
        schemaVersion: LAUNCHER_SCHEMA_VERSION,
        projectKey: project.projectKey,
        configVersion: config.versionNumber,
        websiteUrl: config.websiteUrl,
        issuedAt: config.createdAt
      });

      return reply
        .header('cache-control', 'no-store')
        .header('access-control-allow-origin', '*')
        .send(payload);
    }
  );

  app.post<{ Body: CreateProjectBody }>('/api/v1/projects', async (request, reply) => {
    const { name, appId, appTitle, websiteUrl } = request.body ?? {};

    if (!name || !appTitle) return reply.code(400).send(badRequest('name and appTitle are required'));
    if (!APP_ID.test(appId ?? '')) return reply.code(400).send(badRequest('invalid appId'));
    if (!isHttpUrl(websiteUrl ?? '')) return reply.code(400).send(badRequest('websiteUrl must be http(s)'));

    const db = await store.load();
    if (db.projects.some((item) => item.appId === appId)) {
      return reply.code(409).send(badRequest('appId already exists'));
    }

    const config: ConfigVersion = {
      id: randomUUID(),
      versionNumber: 1,
      websiteUrl,
      createdAt: new Date().toISOString()
    };

    const project: Project = {
      id: randomUUID(),
      projectKey: newProjectKey(),
      name,
      appId,
      appTitle,
      createdAt: new Date().toISOString(),
      activeConfigVersionId: config.id,
      configs: [config]
    };

    db.projects.push(project);
    await store.save(db);

    return reply.code(201).send(project);
  });

  app.get('/api/v1/projects', async () => {
    const db = await store.load();
    return db.projects;
  });

  app.post<{ Params: { id: string }; Body: { websiteUrl: string } }>(
    '/api/v1/projects/:id/configurations',
    async (request, reply) => {
      const { websiteUrl } = request.body ?? {};
      if (!isHttpUrl(websiteUrl ?? '')) {
        return reply.code(400).send(badRequest('websiteUrl must be http(s)'));
      }

      const db = await store.load();
      const project = db.projects.find((item) => item.id === request.params.id);
      if (!project) return reply.code(404).send(badRequest('project not found'));

      const previous = project.configs.at(-1);
      const config: ConfigVersion = {
        id: randomUUID(),
        versionNumber: (previous?.versionNumber ?? 0) + 1,
        websiteUrl,
        createdAt: new Date().toISOString()
      };

      project.configs.push(config);
      project.activeConfigVersionId = config.id;
      await store.save(db);

      return reply.code(201).send(config);
    }
  );

  app.post<{ Params: { id: string } }>('/api/v1/projects/:id/builds', async (request, reply) => {
    const db = await store.load();
    const project = db.projects.find((item) => item.id === request.params.id);
    if (!project) return reply.code(404).send(badRequest('project not found'));

    const config = project.configs.find((item) => item.id === project.activeConfigVersionId);
    if (!config) return reply.code(500).send(badRequest('project has no active config'));

    const configUrl = `${options.configBaseUrl}/api/v1/launcher-config/${project.projectKey}`;

    try {
      const result = await buildIpk(
        {
          appId: project.appId,
          title: project.appTitle,
          version: '1.0.0',
          configUrl
        },
        {
          outDir: join(artifactsDir, randomUUID()),
          ...(options.cliScript ? { cliScript: options.cliScript } : {})
        }
      );

      const buildId = randomUUID();
      const build = {
        id: buildId,
        projectId: project.id,
        state: 'completed' as const,
        cliVersion,
        artifactPath: result.ipkPath,
        artifactSizeBytes: result.sizeBytes,
        sha256: result.sha256,
        createdAt: new Date().toISOString()
      };

      db.builds.push(build);
      await store.save(db);

      return reply.code(201).send(build);
    } catch (error) {
      const build = {
        id: randomUUID(),
        projectId: project.id,
        state: 'failed' as const,
        cliVersion,
        errorCode: 'PACKAGE_FAILED',
        createdAt: new Date().toISOString()
      };
      db.builds.push(build);
      await store.save(db);

      request.log.error({ err: error }, 'build failed');
      return reply.code(500).send(build);
    }
  });

  app.get<{ Params: { buildId: string } }>('/api/v1/builds/:buildId/artifact', async (request, reply) => {
    const db = await store.load();
    const build = db.builds.find((item) => item.id === request.params.buildId);
    if (!build?.artifactPath) return reply.code(404).send(badRequest('artifact not found'));

    const bytes = await readFile(build.artifactPath);
    return reply
      .type('application/octet-stream')
      .header('content-disposition', `attachment; filename="${build.id}.ipk"`)
      .send(bytes);
  });

  return app;
}
