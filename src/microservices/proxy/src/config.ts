export interface Config {
  port: number;
  monolithUrl: URL;
  moviesServiceUrl: URL;
  eventsServiceUrl: URL;
  gradualMigration: boolean;
  moviesMigrationPercent: number;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Environment variable ${name} is required`);
  }
  return value;
}

function parsePercent(value: string): number {
  const percent = Number(value);
  if (value.trim() === '' || !Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error(`MOVIES_MIGRATION_PERCENT must be a number from 0 to 100, got "${value}"`);
  }
  return percent;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 8000),
    monolithUrl: new URL(required(env, 'MONOLITH_URL')),
    moviesServiceUrl: new URL(required(env, 'MOVIES_SERVICE_URL')),
    eventsServiceUrl: new URL(env.EVENTS_SERVICE_URL ?? 'http://events-service:8082'),
    gradualMigration: env.GRADUAL_MIGRATION === 'true',
    moviesMigrationPercent: parsePercent(env.MOVIES_MIGRATION_PERCENT ?? '0'),
  };
}
