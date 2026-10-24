import { describe, expect, it } from 'vitest';
import { AgentJobSchema } from '../src/index';

const job = {
  jobId: 'j1',
  nonce: '0123456789abcdef',
  expiresAt: '2026-10-24T00:00:00Z',
  operation: 'install-and-launch',
  appId: 'com.example.phase0',
  buildId: 'b1'
};

describe('AgentJobSchema', () => {
  it('accepts an install-and-launch job', () => {
    expect(AgentJobSchema.safeParse(job).success).toBe(true);
  });

  it('rejects an operation outside the allowlist', () => {
    expect(AgentJobSchema.safeParse({ ...job, operation: 'shell' }).success).toBe(false);
  });

  it('rejects a nonce shorter than 16 characters', () => {
    expect(AgentJobSchema.safeParse({ ...job, nonce: 'short' }).success).toBe(false);
  });

  it('rejects an app id without a reverse-domain form', () => {
    expect(AgentJobSchema.safeParse({ ...job, appId: 'phase0' }).success).toBe(false);
  });

  it('rejects an app id with upper case', () => {
    expect(AgentJobSchema.safeParse({ ...job, appId: 'com.Example.phase0' }).success).toBe(false);
  });

  it('rejects an expired-looking timestamp that is not a date', () => {
    expect(AgentJobSchema.safeParse({ ...job, expiresAt: 'soon' }).success).toBe(false);
  });
});
