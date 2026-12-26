import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createEvent, ValidationError, type EventType } from './events.js';
import type { Broker } from './kafka.js';

const MAX_BODY_BYTES = 1024 * 1024;

const EVENT_ROUTES: Record<string, EventType> = {
  '/api/events/movie': 'movie',
  '/api/events/user': 'user',
  '/api/events/payment': 'payment',
};

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new ValidationError('Request body is too large');
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ValidationError('Request body must be valid JSON');
  }
}

async function handle(req: IncomingMessage, res: ServerResponse, broker: Broker): Promise<void> {
  const path = (req.url ?? '/').split('?')[0];

  if (req.method === 'GET' && path === '/api/events/health') {
    sendJson(res, 200, { status: true });
    return;
  }

  const type = EVENT_ROUTES[path];
  if (req.method !== 'POST' || !type) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  const event = createEvent(type, await readJson(req));
  const { partition, offset } = await broker.publish(event);
  sendJson(res, 201, { status: 'success', partition, offset, event });
}

export function createEventsServer(broker: Broker): Server {
  return createServer((req, res) => {
    handle(req, res, broker).catch((error: Error) => {
      const statusCode = error instanceof ValidationError ? 400 : 500;
      console.error(`${req.method} ${req.url} failed: ${error.message}`);
      sendJson(res, statusCode, {
        error: statusCode === 400 ? error.message : 'Internal server error',
      });
    });
  });
}
