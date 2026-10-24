import { z } from 'zod';
import { isIsoDate } from './url';

export const AGENT_OPERATIONS = ['install', 'launch', 'install-and-launch'] as const;

export const AgentOperationSchema = z.enum(AGENT_OPERATIONS);

export const AgentJobSchema = z.object({
  jobId: z.string().min(1),
  nonce: z.string().min(16),
  expiresAt: z.string().refine(isIsoDate, 'must be a parseable date'),
  operation: AgentOperationSchema,
  appId: z.string().regex(/^[a-z][a-z0-9]*(\.[a-z0-9-]+)+$/),
  buildId: z.string().min(1)
});

export type AgentOperation = z.infer<typeof AgentOperationSchema>;
export type AgentJob = z.infer<typeof AgentJobSchema>;
