import { z } from 'zod';

const DEFAULT_PORT = 5000;
const DEFAULT_NODE_ENV = 'development';
const DEFAULT_CLIENT_URL = 'http://localhost:5173';
const MONGO_URI_ERROR =
  'MONGODB_URI must be a valid mongodb:// or mongodb+srv:// connection URI';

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

function buildEnvSchema(requireDatabase) {
  return z.object({
    PORT: portSchema,
    NODE_ENV: nodeEnvSchema,
    CLIENT_URL: clientUrlSchema,
    MONGODB_URI: requireDatabase ? requiredMongoUriSchema : optionalMongoUriSchema,
  });
}

export function parseEnv(rawEnv = process.env, { requireDatabase = false } = {}) {
  const result = buildEnvSchema(requireDatabase).safeParse({
    PORT: rawEnv.PORT,
    NODE_ENV: rawEnv.NODE_ENV,
    CLIENT_URL: rawEnv.CLIENT_URL,
    MONGODB_URI: rawEnv.MONGODB_URI,
  });

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `- ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');

    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  const data = { ...result.data };
  if (data.MONGODB_URI === undefined) {
    delete data.MONGODB_URI;
  }

  return Object.freeze(data);
}

const env = parseEnv(process.env);

export default env;
