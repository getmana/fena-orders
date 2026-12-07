const DEFAULT_PORT = 3001;
const MIN_PORT = 1;
const MAX_PORT = 65535;
const MIN_FAILURE_RATE = 0;
const MAX_FAILURE_RATE = 1;

const POSTGRES_PROTOCOLS = ['postgres:', 'postgresql:'];
const REDIS_PROTOCOLS = ['redis:', 'rediss:'];
const HTTP_PROTOCOLS = ['http:', 'https:'];

export interface Env {
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  PAYMENT_WEBHOOK_URL: string;
  MOCK_PROVIDER_FAILURE_RATE: number;
  MOCK_MAILER_FAILURE_RATE: number;
}

type Raw = Record<string, unknown>;

// An empty string counts as missing, so `DATABASE_URL= node dist/main` fails.
const readString = (raw: Raw, key: string): string | undefined => {
  const value = raw[key];
  return typeof value === 'string' && value.trim() !== ''
    ? value.trim()
    : undefined;
};

const requireUrl = (
  raw: Raw,
  key: string,
  protocols: string[],
  errors: string[],
): string => {
  const value = readString(raw, key);
  if (value === undefined) {
    errors.push(`${key} is required`);
    return '';
  }
  try {
    if (protocols.includes(new URL(value).protocol)) return value;
  } catch {
    // fall through to the error below
  }
  // Never echo the value: URLs can hold credentials.
  errors.push(
    `${key} must be a URL starting with ${protocols.map((p) => `${p}//`).join(' or ')}`,
  );
  return '';
};

const requireNumberInRange = (
  raw: Raw,
  key: string,
  min: number,
  max: number,
  errors: string[],
  { integer = false, fallback }: { integer?: boolean; fallback?: number } = {},
): number => {
  const value = readString(raw, key);
  if (value === undefined) {
    if (fallback !== undefined) return fallback;
    errors.push(`${key} is required`);
    return NaN;
  }
  const parsed = Number(value);
  if (
    Number.isNaN(parsed) ||
    parsed < min ||
    parsed > max ||
    (integer && !Number.isInteger(parsed))
  ) {
    errors.push(
      `${key} must be ${integer ? 'an integer' : 'a number'} from ${min} to ${max}, got "${value}"`,
    );
  }
  return parsed;
};

/** Validates the variables listed in .env.example. Throws one error that lists every problem. */
export const validateEnv = (raw: Raw): Env => {
  const errors: string[] = [];
  const env: Env = {
    PORT: requireNumberInRange(raw, 'PORT', MIN_PORT, MAX_PORT, errors, {
      integer: true,
      fallback: DEFAULT_PORT,
    }),
    DATABASE_URL: requireUrl(raw, 'DATABASE_URL', POSTGRES_PROTOCOLS, errors),
    REDIS_URL: requireUrl(raw, 'REDIS_URL', REDIS_PROTOCOLS, errors),
    PAYMENT_WEBHOOK_URL: requireUrl(
      raw,
      'PAYMENT_WEBHOOK_URL',
      HTTP_PROTOCOLS,
      errors,
    ),
    MOCK_PROVIDER_FAILURE_RATE: requireNumberInRange(
      raw,
      'MOCK_PROVIDER_FAILURE_RATE',
      MIN_FAILURE_RATE,
      MAX_FAILURE_RATE,
      errors,
    ),
    MOCK_MAILER_FAILURE_RATE: requireNumberInRange(
      raw,
      'MOCK_MAILER_FAILURE_RATE',
      MIN_FAILURE_RATE,
      MAX_FAILURE_RATE,
      errors,
    ),
  };

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment (see backend/.env.example):\n${errors.map((e) => `  - ${e}`).join('\n')}`,
    );
  }
  return env;
};
