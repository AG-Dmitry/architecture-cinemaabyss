import { request, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http';
import { pipeline } from 'node:stream';
import type { Upstream } from './router.js';

const UPSTREAM_TIMEOUT_MS = 30_000;

// Заголовки, относящиеся только к одному соединению, дальше не передаются
const HOP_BY_HOP = ['connection', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade'];

function endToEndHeaders(headers: IncomingHttpHeaders): IncomingHttpHeaders {
  const result = { ...headers };
  for (const name of HOP_BY_HOP) {
    delete result[name];
  }
  return result;
}

export function forward(req: IncomingMessage, res: ServerResponse, upstream: Upstream): void {
  const headers = endToEndHeaders(req.headers);
  if (req.headers['transfer-encoding']) {
    headers['transfer-encoding'] = 'chunked';
  }

  const proxyReq = request(
    {
      protocol: upstream.url.protocol,
      hostname: upstream.url.hostname,
      port: upstream.url.port,
      method: req.method,
      path: req.url,
      headers,
      timeout: UPSTREAM_TIMEOUT_MS,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode ?? 502, endToEndHeaders(proxyRes.headers));
      pipeline(proxyRes, res, (error) => {
        if (error) {
          console.error(`Response from ${upstream.name} interrupted: ${error.message}`);
        }
      });
    },
  );

  proxyReq.on('timeout', () => proxyReq.destroy(new Error('upstream timeout')));

  proxyReq.on('error', (error) => {
    console.error(`${upstream.name} is unavailable: ${error.message}`);
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Bad Gateway' }));
  });

  req.pipe(proxyReq);
}
