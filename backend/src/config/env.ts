import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("mongodb://127.0.0.1:27017/gatherwell?replicaSet=rs0"),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default("development-only-access-secret-please-change"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default("development-only-refresh-secret-please-change"),
  PII_ENCRYPTION_KEY: z
    .string()
    .default("development-only-pii-key-must-be-replaced"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  AGE_OF_MAJORITY: z.coerce.number().int().min(18).max(21).default(18),
  LOCATION_PRIVACY_RADIUS_METERS: z.coerce
    .number()
    .int()
    .min(100)
    .default(1000),
  LOCATION_SEARCH_URL: z
    .string()
    .url()
    .default("https://nominatim.openstreetmap.org/search"),
  LOCATION_REVERSE_URL: z
    .string()
    .url()
    .default("https://nominatim.openstreetmap.org/reverse"),
  VERIFICATION_PROVIDER: z.enum(["mock", "external"]).default("mock"),
  PAYMENT_PROVIDER: z.enum(["mock", "external"]).default("mock"),
  MAP_PROVIDER: z.enum(["mock", "external"]).default("mock"),
  CALLING_PROVIDER: z.enum(["mock", "external"]).default("mock"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
}

export const env = parsed.data;

if (
  env.NODE_ENV === "production" &&
  (env.JWT_ACCESS_SECRET.startsWith("development-only-") ||
    env.JWT_REFRESH_SECRET.startsWith("development-only-") ||
    env.PII_ENCRYPTION_KEY.startsWith("development-only-") ||
    [
      env.JWT_ACCESS_SECRET,
      env.JWT_REFRESH_SECRET,
      env.PII_ENCRYPTION_KEY,
    ].some((value) => /replace-with|change-me|example/i.test(value)) ||
    env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET ||
    Buffer.from(env.PII_ENCRYPTION_KEY, "base64").length !== 32)
) {
  throw new Error(
    "Production requires explicitly configured JWT and PII encryption secrets.",
  );
}
