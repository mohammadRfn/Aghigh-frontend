import { z } from 'zod';

const schema = z.object({
  VITE_API_URL: z.url().default('http://localhost:8000/api/v1'),
  VITE_API_ORIGIN: z.url().default('http://localhost:8000'),
  VITE_REVERB_APP_KEY: z.string().default(''),
  VITE_REVERB_HOST: z.string().default('localhost'),
  VITE_REVERB_PORT: z.coerce.number().int().positive().default(8000),
  VITE_REVERB_SCHEME: z.enum(['http', 'https']).default('http'),
  VITE_SENTRY_DSN: z.string().default(''),
  VITE_GRAFANA_URL: z.string().default(''),
  VITE_ORDER_MAX_ITEMS: z.coerce.number().int().positive().default(20),
  VITE_ORDER_MAX_QUANTITY: z.coerce.number().int().positive().default(10),
  VITE_CURRENCY_DISPLAY: z.enum(['minor', 'toman']).default('minor'),
});

export type Env = z.infer<typeof schema>;

/** Parses the Vite environment once. Empty strings count as "not set" so a blank .env.local line uses the default. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));
  return schema.parse(cleaned);
}

export const env: Env = parseEnv(import.meta.env);
