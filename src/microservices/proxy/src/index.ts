import { createServer } from 'node:http';
import { loadConfig } from './config.js';
import { forward } from './forward.js';
import { selectUpstream } from './router.js';

const config = loadConfig();

const server = createServer((req, res) => {
  const path = (req.url ?? '/').split('?', 1)[0];

  if (req.method === 'GET' && path === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Strangler Fig Proxy is healthy');
    return;
  }

  const upstream = selectUpstream(path, config);
  console.log(`${req.method} ${req.url} -> ${upstream.name}`);
  forward(req, res, upstream);
});

server.listen(config.port, () => {
  console.log(
    `Proxy service listening on port ${config.port}, ` +
      `GRADUAL_MIGRATION=${config.gradualMigration}, ` +
      `MOVIES_MIGRATION_PERCENT=${config.moviesMigrationPercent}`,
  );
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    console.log(`${signal} received, shutting down`);
    server.close(() => process.exit(0));
    server.closeIdleConnections();
  });
}
