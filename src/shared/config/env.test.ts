import { describe, expect, it } from 'vitest';

import { parseEnv } from './env';

describe('parseEnv', () => {
  it('falls back to the local development defaults', () => {
    const env = parseEnv({});
    expect(env.VITE_API_URL).toBe('http://localhost:8000/api/v1');
    expect(env.VITE_REVERB_PORT).toBe(8000);
  });

  it('treats blank values as unset and rejects invalid ones', () => {
    expect(parseEnv({ VITE_REVERB_HOST: '' }).VITE_REVERB_HOST).toBe('localhost');
    expect(() => parseEnv({ VITE_API_URL: 'not a url' })).toThrow();
  });
});
