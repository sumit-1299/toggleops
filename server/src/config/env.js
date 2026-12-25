import { z } from 'zod';

const DEFAULT_PORT = 5000;
const DEFAULT_NODE_ENV = 'development';
const DEFAULT_CLIENT_URL = 'http://localhost:5173';
export const DEFAULT_JWT_EXPIRES_IN = '1h';
export const MIN_JWT_SECRET_BYTES = 32;

const MONGO_URI_ERROR =
  'MONGODB_URI must be a valid mongodb:// or mongodb+srv:// connection URI';
const JWT_SECRET_ERROR = `JWT_SECRET must be at least ${MIN_JWT_SECRET_BYTES} bytes`;
const JWT_EXPIRES_IN_ERROR =
  'JWT_EXPIRES_IN must be a positive duration such as 30m, 1h or 7d';

const DURATION_UNITS_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export function parseDurationToMs(duration) {
  if (typeof duration !== 'string') {
    throw new Error(JWT_EXPIRES_IN_ERROR);
  }

  const match = /^([1-9]\d*)([smhd])$/.exec(duration.trim());
  if (!match) {
    throw new Error(JWT_EXPIRES_IN_ERROR);
  }

  return Number(match[1]) * DURATION_UNITS_MS[match[2]];
}

const portSchema = z.preprocess(
  (value) => {
    if (value === undefined) return DEFAULT_PORT;

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return DEFAULT_PORT;
      if (!/^\d+$/.test(trimmed)) return Number.NaN;
      return Number(trimmed);
    }

    return value;
  },
  z
    .number('PORT must be an integer between 1 and 65535')
    .int('PORT must be an integer between 1 and 65535')
    .min(1, 'PORT must be an integer between 1 and 65535')
    .max(65535, 'PORT must be an integer between 1 and 65535'),
);

const nodeEnvSchema = z.preprocess(
  (value) => {
    if (value === undefined) return DEFAULT_NODE_ENV;
    if (typeof value === 'string' && value.trim() === '') return DEFAULT_NODE_ENV;
    return typeof value === 'string' ? value.trim() : value;
  },
  z.enum(
    ['development', 'test', 'production'],
    'NODE_ENV must be one of: development, test, production',
  ),
);

const clientUrlSchema = z
  .preprocess((value) => {
    if (value === undefined) return DEFAULT_CLIENT_URL;
    if (typeof value === 'string' && value.trim() === '') return DEFAULT_CLIENT_URL;
    return typeof value === 'string' ? value.trim() : value;
  }, z.string('CLIENT_URL must be a valid HTTP or HTTPS origin'))
  .transform((rawValue, ctx) => {
    let parsed;

    try {
      parsed = new URL(rawValue);
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: 'CLIENT_URL must be a valid HTTP or HTTPS origin',
      });
      return z.NEVER;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      ctx.addIssue({
        code: 'custom',
        message: 'CLIENT_URL must use http or https protocol',
      });
      return z.NEVER;
    }

    if (parsed.username !== '' || parsed.password !== '') {
      ctx.addIssue({
        code: 'custom',
        message: 'CLIENT_URL must not contain credentials',
      });
      return z.NEVER;
    }

    if (parsed.pathname !== '/') {
      ctx.addIssue({
        code: 'custom',
        message: 'CLIENT_URL must not contain a non-root path',
      });
      return z.NEVER;
    }

    if (parsed.search !== '' || rawValue.includes('?')) {
      ctx.addIssue({
        code: 'custom',
        message: 'CLIENT_URL must not contain query parameters',
      });
      return z.NEVER;
    }

    if (parsed.hash !== '' || rawValue.includes('#')) {
      ctx.addIssue({
        code: 'custom',
        message: 'CLIENT_URL must not contain fragments',
      });
      return z.NEVER;
    }

    return parsed.origin;
  });

export function isValidMongoUri(value) {
  if (typeof value !== 'string') return false;

  const trimmed = value.trim();
  if (trimmed === '' || /\s/.test(trimmed)) return false;

  const match = /^mongodb(?:\+srv)?:\/\/([^/?#]+)/i.exec(trimmed);
  if (!match) return false;

  const authority = match[1];
  const atIndex = authority.lastIndexOf('@');
  const hostsPart = atIndex === -1 ? authority : authority.slice(atIndex + 1);

  return hostsPart.trim() !== '';
}

const optionalMongoUriSchema = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed === '' ? undefined : trimmed;
    }
    return value;
  },
  z
    .string(MONGO_URI_ERROR)
    .refine(isValidMongoUri, { message: MONGO_URI_ERROR })
    .optional(),
);

const requiredMongoUriSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim() : value),
  z
    .string('MONGODB_URI is required')
    .min(1, 'MONGODB_URI is required')
    .refine(isValidMongoUri, { message: MONGO_URI_ERROR }),
);

function hasMinJwtSecretBytes(value) {
  return (
    typeof value === 'string' &&
    value.trim() !== '' &&
    Buffer.byteLength(value, 'utf8') >= MIN_JWT_SECRET_BYTES
  );
}

const optionalJwtSecretSchema = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (typeof value === 'string' && value.trim() === '') return undefined;
    return value;
  },
  z
    .string(JWT_SECRET_ERROR)
    .refine(hasMinJwtSecretBytes, { message: JWT_SECRET_ERROR })
    .optional(),
);

const requiredJwtSecretSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string' && value.trim() === '') return '';
    return value;
  },
  z
    .string('JWT_SECRET is required')
    .min(1, 'JWT_SECRET is required')
    .refine(hasMinJwtSecretBytes, { message: JWT_SECRET_ERROR }),
);

const optionalJwtExpiresInSchema = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed === '' ? undefined : trimmed;
    }
    return value;
  },
  z
    .string(JWT_EXPIRES_IN_ERROR)
    .regex(/^[1-9]\d*[smhd]$/, JWT_EXPIRES_IN_ERROR)
    .optional(),
);

const requiredJwtExpiresInSchema = z.preprocess(
  (value) => {
    if (value === undefined) return DEFAULT_JWT_EXPIRES_IN;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed === '' ? DEFAULT_JWT_EXPIRES_IN : trimmed;
    }
    return value;
  },
  z.string(JWT_EXPIRES_IN_ERROR).regex(/^[1-9]\d*[smhd]$/, JWT_EXPIRES_IN_ERROR),
);

function buildEnvSchema(requireDatabase, requireAuth) {
  return z.object({
    PORT: portSchema,
    NODE_ENV: nodeEnvSchema,
    CLIENT_URL: clientUrlSchema,
    MONGODB_URI: requireDatabase ? requiredMongoUriSchema : optionalMongoUriSchema,
    JWT_SECRET: requireAuth ? requiredJwtSecretSchema : optionalJwtSecretSchema,
    JWT_EXPIRES_IN: requireAuth ? requiredJwtExpiresInSchema : optionalJwtExpiresInSchema,
  });
}

export function parseEnv(
  rawEnv = process.env,
  { requireDatabase = false, requireAuth = false } = {},
) {
  const result = buildEnvSchema(requireDatabase, requireAuth).safeParse({
    PORT: rawEnv.PORT,
    NODE_ENV: rawEnv.NODE_ENV,
    CLIENT_URL: rawEnv.CLIENT_URL,
    MONGODB_URI: rawEnv.MONGODB_URI,
    JWT_SECRET: rawEnv.JWT_SECRET,
    JWT_EXPIRES_IN: rawEnv.JWT_EXPIRES_IN,
  });

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `- ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');

    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  const data = { ...result.data };
  for (const key of ['MONGODB_URI', 'JWT_SECRET', 'JWT_EXPIRES_IN']) {
    if (data[key] === undefined) {
      delete data[key];
    }
  }

  return Object.freeze(data);
}

const env = parseEnv(process.env);

export default env;
