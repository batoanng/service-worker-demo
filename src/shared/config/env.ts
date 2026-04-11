import { z } from 'zod';

const fallbackAppName = "Service Worker Demo";

export const envSchema = z.object({
  appName: z.string().trim().min(1),
  apiBaseUrl: z.string().trim().min(1),
});

export type Env = z.infer<typeof envSchema>;
