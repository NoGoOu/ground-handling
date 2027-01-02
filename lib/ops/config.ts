import { publicBaseUrl } from "@/lib/calendar/public-url";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";

// Production mode (docs/spec/uzemeltetes.md, "Telepítés"): the settings are
// checked before the app starts, and nothing starts while one is missing or
// wrong. Pure functions over the environment; a problem names the setting,
// never its value, so no secret reaches the log.

export type Env = Readonly<Record<string, string | undefined>>;

const c = messages.ops.config;

/** The demo values of docker-compose.yml, which must not reach production. */
const DEMO_AUTH_SECRET = "insecure-demo-secret-change-me";
const DEMO_DB_PASSWORD = "ground_handling";

export const MIN_AUTH_SECRET_LENGTH = 32;
export const MIN_DB_PASSWORD_LENGTH = 16;

/**
 * How the app runs. "local-test" is the continuous test with real flights and
 * made-up staff on the owner's own machine (docs/spec/uzemeltetes.md,
 * "Üzemmódok"): no demo data and own secrets as in production, but neither a
 * domain nor HTTPS.
 */
export type AppMode = "development" | "local-test" | "production";

/** The mode APP_ENV gives, development when it is not set; null for a value we do not know. */
export function appMode(env: Env): AppMode | null {
  switch (env.APP_ENV ?? "") {
    case "":
    case "development":
      return "development";
    case "local-test":
      return "local-test";
    case "production":
      return "production";
    default:
      return null;
  }
}

export function isProduction(env: Env): boolean {
  return appMode(env) === "production";
}

const value = (env: Env, name: string) => env[name]?.trim() ?? "";

/** A host name like "beosztas.example.com": no scheme, no port, no path. */
const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;

function collector() {
  const problems: string[] = [];
  return { problems, add: (name: string, text: string) => void problems.push(fmt(c.problem, { name, text })) };
}

/**
 * Every problem with the settings of the mode, checked before the app starts;
 * an unknown APP_ENV is one, so that a typo never ends up in the demo mode.
 */
export function configProblems(env: Env): string[] {
  const mode = appMode(env);
  if (mode === "production") return productionConfigProblems(env);
  if (mode === "local-test") return localTestConfigProblems(env);
  return mode ? [] : [fmt(c.problem, { name: "APP_ENV", text: c.appEnv })];
}

/** The local test mode wants its own secrets; it needs no domain and no public address. */
export function localTestConfigProblems(env: Env): string[] {
  const { problems, add } = collector();
  checkSecrets(env, add, c.demoValueLocalTest);
  return problems;
}

/** The secret of the sessions and the database's password and address. */
function checkSecrets(env: Env, add: (name: string, text: string) => void, demoValue: string) {
  const secret = value(env, "AUTH_SECRET");
  if (!secret) add("AUTH_SECRET", c.missing);
  else if (secret === DEMO_AUTH_SECRET) add("AUTH_SECRET", demoValue);
  else if (secret.length < MIN_AUTH_SECRET_LENGTH) add("AUTH_SECRET", fmt(c.tooShort, { min: MIN_AUTH_SECRET_LENGTH }));

  const dbPassword = value(env, "POSTGRES_PASSWORD");
  if (!dbPassword) add("POSTGRES_PASSWORD", c.missing);
  else if (dbPassword === DEMO_DB_PASSWORD) add("POSTGRES_PASSWORD", demoValue);
  else if (dbPassword.length < MIN_DB_PASSWORD_LENGTH) add("POSTGRES_PASSWORD", fmt(c.tooShort, { min: MIN_DB_PASSWORD_LENGTH }));
  // It goes into DATABASE_URL as it is, so it must not need escaping there.
  else if (!/^[A-Za-z0-9._~-]+$/.test(dbPassword)) add("POSTGRES_PASSWORD", c.urlSafe);

  if (!value(env, "DATABASE_URL")) add("DATABASE_URL", c.missing);
}

/** Every problem with the production settings, as "NAME: what is wrong"; empty when all is well. */
export function productionConfigProblems(env: Env): string[] {
  const { problems, add } = collector();

  const domain = value(env, "DOMAIN");
  if (!domain) add("DOMAIN", c.missing);
  else if (!HOST_RE.test(domain)) add("DOMAIN", c.domain);

  const publicUrl = value(env, "APP_PUBLIC_URL");
  const base = publicBaseUrl(publicUrl);
  if (!publicUrl) add("APP_PUBLIC_URL", c.missing);
  else if (!base || !base.startsWith("https://")) add("APP_PUBLIC_URL", c.publicUrl);
  else if (domain && new URL(base).hostname !== domain.toLowerCase()) add("APP_PUBLIC_URL", c.publicUrlDomain);

  checkSecrets(env, add, c.demoValue);

  // SMTP is optional: without it nothing is sent, only logged
  // (docs/spec/uzenetek.md, "MVT előállítása és küldése").
  if (value(env, "SMTP_HOST")) {
    const port = value(env, "SMTP_PORT");
    if (port && !(/^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65535)) add("SMTP_PORT", c.port);
    const secure = value(env, "SMTP_SECURE");
    if (secure && secure !== "true" && secure !== "false") add("SMTP_SECURE", c.trueFalse);
  }
  return problems;
}

/** The demo seed replaces every row with demo data, so it runs in development only. */
export function seedAllowed(env: Env): boolean {
  return appMode(env) === "development";
}

/** The Ikarus import and refresh: never in production (docs/spec/jaratrend-import.md, "Adatvédelem"). */
export function ikarusAllowed(env: Env): boolean {
  const mode = appMode(env);
  return mode === "development" || mode === "local-test";
}

/** The invented staff of the test (docs/spec/kitalalt-szemelyzet.md): where the Ikarus import may run. */
export const inventedStaffAllowed = ikarusAllowed;

/** Taking back a publication (docs/tervek/szerver.md, "Publikálás visszavonása a tesztben"): in production a published roster stays locked. */
export const takeBackAllowed = ikarusAllowed;

/** Bringing past flights to the rules as they are now (docs/tervek/szerver.md, "A mintanap"): in production the past stays as it was. */
export const pastReevaluationAllowed = ikarusAllowed;
