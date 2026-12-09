/**
 * Base URL of the Nest API, without a trailing slash. Server-side only: it is
 * never exposed as NEXT_PUBLIC_, and the browser reaches the API through the
 * /api rewrite instead.
 */
export const readApiUrl = (): string => {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    throw new Error(
      'API_URL is not set. Copy frontend/.env.example to frontend/.env.',
    );
  }
  return apiUrl.replace(/\/+$/, '');
};
