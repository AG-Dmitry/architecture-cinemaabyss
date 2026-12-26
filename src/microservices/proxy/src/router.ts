import type { Config } from './config.js';

export interface Upstream {
  name: 'monolith' | 'movies-service' | 'events-service';
  url: URL;
}

function matches(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

export function selectUpstream(path: string, config: Config): Upstream {
  const monolith: Upstream = { name: 'monolith', url: config.monolithUrl };
  const movies: Upstream = { name: 'movies-service', url: config.moviesServiceUrl };

  // Этого пути нет в монолите, поэтому фиче-флаг к нему не применяется
  if (path === '/api/movies/health') {
    return movies;
  }

  if (matches(path, '/api/movies')) {
    // Strangler Fig: при включённом флаге в микросервис идёт заданный процент запросов,
    // при выключенном — весь трафик домена
    const toMovies = !config.gradualMigration || Math.random() * 100 < config.moviesMigrationPercent;
    return toMovies ? movies : monolith;
  }

  if (matches(path, '/api/events')) {
    return { name: 'events-service', url: config.eventsServiceUrl };
  }

  return monolith;
}
