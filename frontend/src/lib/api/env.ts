export const readApiUrl = (): string => {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    throw new Error(
      'API_URL is not set. Copy frontend/.env.example to frontend/.env.',
    );
  }
  return apiUrl.replace(/\/+$/, '');
};
