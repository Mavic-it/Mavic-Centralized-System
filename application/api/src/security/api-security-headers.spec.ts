import { describe, expect, it } from 'vitest';
import { getApiSecurityHeaders } from './api-security-headers.js';

describe('API security headers', () => {
  it('sets baseline headers for every response', () => {
    expect(getApiSecurityHeaders({ isProduction: false, isSecure: false })).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
  });

  it('sets HSTS only for secure production requests', () => {
    expect(getApiSecurityHeaders({ isProduction: true, isSecure: true })).toMatchObject({
      'Strict-Transport-Security': 'max-age=31536000',
    });
    expect(getApiSecurityHeaders({ isProduction: true, isSecure: false })).not.toHaveProperty(
      'Strict-Transport-Security',
    );
    expect(getApiSecurityHeaders({ isProduction: false, isSecure: true })).not.toHaveProperty(
      'Strict-Transport-Security',
    );
  });
});
