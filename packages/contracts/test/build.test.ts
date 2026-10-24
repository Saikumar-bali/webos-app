import { describe, expect, it } from 'vitest';
import { BuildRequestSchema, BuildResultSchema, BUILD_STATES } from '../src/index';

const request = { projectId: 'p1', configVersionId: 'c1' };

const result = {
  buildId: 'b1',
  state: 'completed',
  cliVersion: '3.2.6',
  artifactSha256: 'a'.repeat(64),
  artifactSizeBytes: 23431
};

describe('BuildRequestSchema', () => {
  it('accepts a project and config version', () => {
    expect(BuildRequestSchema.safeParse(request).success).toBe(true);
  });

  it('rejects an empty project id', () => {
    expect(BuildRequestSchema.safeParse({ ...request, projectId: '' }).success).toBe(false);
  });
});

describe('BuildResultSchema', () => {
  it('accepts a completed build', () => {
    expect(BuildResultSchema.safeParse(result).success).toBe(true);
  });

  it('accepts a queued build with no artifact yet', () => {
    expect(BuildResultSchema.safeParse({ buildId: 'b1', state: 'queued', cliVersion: '3.2.6' }).success).toBe(
      true
    );
  });

  it('rejects a malformed hash', () => {
    expect(BuildResultSchema.safeParse({ ...result, artifactSha256: 'nope' }).success).toBe(false);
  });

  it('rejects an unknown state', () => {
    expect(BuildResultSchema.safeParse({ ...result, state: 'running' }).success).toBe(false);
  });

  it('covers every state the pipeline can report', () => {
    for (const state of BUILD_STATES) {
      expect(BuildResultSchema.safeParse({ ...result, state }).success).toBe(true);
    }
  });
});
