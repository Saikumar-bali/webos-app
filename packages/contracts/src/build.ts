import { z } from 'zod';

export const BUILD_STATES = [
  'queued',
  'validating',
  'building',
  'packaging',
  'completed',
  'failed',
  'cancelled'
] as const;

export const BuildStateSchema = z.enum(BUILD_STATES);

export const BuildRequestSchema = z.object({
  projectId: z.string().min(1),
  configVersionId: z.string().min(1)
});

export const BuildResultSchema = z.object({
  buildId: z.string().min(1),
  state: BuildStateSchema,
  cliVersion: z.string().min(1),
  artifactSha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  artifactSizeBytes: z.number().int().nonnegative().optional(),
  errorCode: z.string().min(1).optional()
});

export type BuildState = z.infer<typeof BuildStateSchema>;
export type BuildRequest = z.infer<typeof BuildRequestSchema>;
export type BuildResult = z.infer<typeof BuildResultSchema>;
