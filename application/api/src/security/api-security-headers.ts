export function getApiSecurityHeaders({
  isProduction,
  isSecure,
}: {
  isProduction: boolean;
  isSecure: boolean;
}): Readonly<Record<string, string>> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...(isProduction && isSecure
      ? { 'Strict-Transport-Security': 'max-age=31536000' }
      : {}),
  };
}
