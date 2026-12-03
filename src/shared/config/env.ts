import { z } from 'zod';

const webUrl = z.url({ protocol: /^https?$/ });
const schema = z.object({
  VITE_USE_MSW: z.enum(['true', 'false']).default('false'),
  VITE_API_URL: webUrl.default('http://localhost:8000/api/v1'),
  VITE_API_ORIGIN: webUrl.default('http://localhost:8000'),
  VITE_REVERB_APP_KEY: z.string().default(''),
  VITE_REVERB_HOST: z.string().default('localhost'),
  VITE_REVERB_PORT: z.coerce.number().int().positive().default(8000),
  VITE_REVERB_SCHEME: z.enum(['http', 'https']).default('http'),
  VITE_SENTRY_DSN: z.union([webUrl, z.literal('')]).default(''),
  VITE_GRAFANA_URL: z.union([webUrl, z.literal('')]).default(''),
  VITE_ORDER_MAX_ITEMS: z.coerce.number().int().positive().default(20),
  VITE_ORDER_MAX_QUANTITY: z.coerce.number().int().positive().default(10),
  VITE_CURRENCY_DISPLAY: z.enum(['minor', 'toman']).default('minor'),
});

export type Env = z.infer<typeof schema>;

/** Parses the Vite environment once. Empty strings count as "not set" so a blank .env.local line uses the default. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));
  const parsed = schema.parse(cleaned);
  if (new URL(parsed.VITE_API_URL).origin !== new URL(parsed.VITE_API_ORIGIN).origin)
    throw new Error('VITE_API_URL and VITE_API_ORIGIN must share an origin');
  return parsed;
}

export const env: Env = parseEnv(import.meta.env);
