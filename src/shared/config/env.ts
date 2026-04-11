import { z } from 'zod';

const fallbackAppName = 'Service Worker Demo';
const fallbackApiBaseUrl = '/api';

export const envSchema = z.object({
  appName: z.string().trim().min(1),
  apiBaseUrl: z.string().trim().min(1),
});

export type Env = z.infer<typeof envSchema>;

export const env = envSchema.parse({
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? fallbackAppName,
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? fallbackApiBaseUrl,
});
