import { z } from 'zod';
import { isHttpUrl, isIsoDate } from './url';

export const LAUNCHER_SCHEMA_VERSION = 1;

export const LauncherConfigSchema = z.object({
  schemaVersion: z.literal(LAUNCHER_SCHEMA_VERSION),
  projectKey: z.string().min(1).max(128),
  configVersion: z.number().int().nonnegative(),
  websiteUrl: z.string().max(2048).refine(isHttpUrl, 'must be an http(s) URL'),
  issuedAt: z.string().refine(isIsoDate, 'must be a parseable date')
});

export type LauncherConfig = z.infer<typeof LauncherConfigSchema>;
