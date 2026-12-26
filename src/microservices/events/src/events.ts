export type EventType = 'movie' | 'user' | 'payment';

export type Payload = Record<string, unknown>;

export interface Event {
  id: string;
  type: EventType;
  timestamp: string;
  payload: Payload;
}

type FieldType = 'integer' | 'number' | 'string' | 'date-time';

interface EventDefinition {
  topic: string;
  required: Record<string, FieldType>;
  /** Payload fields that make up the event id, e.g. "movie-1-viewed". */
  idFields: [string, string];
}

export const EVENT_DEFINITIONS: Record<EventType, EventDefinition> = {
  movie: {
    topic: 'movie-events',
    required: { movie_id: 'integer', title: 'string', action: 'string' },
    idFields: ['movie_id', 'action'],
  },
  user: {
    topic: 'user-events',
    required: { user_id: 'integer', action: 'string', timestamp: 'date-time' },
    idFields: ['user_id', 'action'],
  },
  payment: {
    topic: 'payment-events',
    required: {
      payment_id: 'integer',
      user_id: 'integer',
      amount: 'number',
      status: 'string',
      timestamp: 'date-time',
    },
    idFields: ['payment_id', 'status'],
  },
};

export class ValidationError extends Error {}

function isValid(value: unknown, type: FieldType): boolean {
  switch (type) {
    case 'integer':
      return Number.isInteger(value);
    case 'number':
      return Number.isFinite(value);
    case 'string':
      return typeof value === 'string' && value !== '';
    case 'date-time':
      return typeof value === 'string' && !Number.isNaN(Date.parse(value));
  }
}

export function createEvent(type: EventType, body: unknown): Event {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const payload = body as Payload;
  const { required, idFields } = EVENT_DEFINITIONS[type];

  for (const [field, fieldType] of Object.entries(required)) {
    if (!isValid(payload[field], fieldType)) {
      throw new ValidationError(`Field "${field}" is required and must be of type ${fieldType}`);
    }
  }

  // Все id поля являются обязательными, поэтому цикл выше необходим для подтверждения
  // того, что они являются строками или числами.
  const idParts = idFields.map((field) => payload[field] as string | number);

  return {
    id: [type, ...idParts].join('-'),
    type,
    // События фильма не содержат собственного timestamp, поэтому используется время получения запроса
    timestamp: typeof payload.timestamp === 'string' ? payload.timestamp : new Date().toISOString(),
    payload,
  };
}
