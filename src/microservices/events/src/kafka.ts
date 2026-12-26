import { Kafka, logLevel, Partitioners, type Consumer, type Producer } from 'kafkajs';
import { EVENT_DEFINITIONS, type Event } from './events.js';

const CLIENT_ID = 'events-service';
const RETRY_DELAY_MS = 5_000;

export interface PublishResult {
  partition: number;
  offset: number;
}

export interface Broker {
  publish(event: Event): Promise<PublishResult>;
  disconnect(): Promise<void>;
}

// необходим, т.к. docker-compose `depends_on` не ждет готовности Kafka
async function withRetry(name: string, action: () => Promise<void>): Promise<void> {
  for (;;) {
    try {
      await action();
      return;
    } catch (error) {
      console.error(`${name} failed, retrying in ${RETRY_DELAY_MS} ms: ${(error as Error).message}`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

async function startConsumer(consumer: Consumer): Promise<void> {
  await consumer.connect();
  await consumer.subscribe({
    topics: Object.values(EVENT_DEFINITIONS).map((definition) => definition.topic),
    fromBeginning: true,
  });
  await consumer.run({
    // kafkajs ожидает промис, но логирование синхронно и ожидание не требуется
    eachMessage: ({ topic, partition, message }) => {
      console.log(
        `Consumed event: topic=${topic} partition=${partition} offset=${message.offset} ` +
          `value=${message.value?.toString() ?? ''}`,
      );
      return Promise.resolve();
    },
  });
}

async function publish(producer: Producer, event: Event): Promise<PublishResult> {
  const { topic } = EVENT_DEFINITIONS[event.type];
  const [metadata] = await producer.send({
    topic,
    messages: [{ key: event.id, value: JSON.stringify(event) }],
  });
  const result = { partition: metadata.partition, offset: Number(metadata.baseOffset) };
  console.log(
    `Produced event: topic=${topic} partition=${result.partition} offset=${result.offset} id=${event.id}`,
  );
  return result;
}

export async function connectBroker(brokers: string[]): Promise<Broker> {
  const kafka = new Kafka({ clientId: CLIENT_ID, brokers, logLevel: logLevel.WARN });
  const producer = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
  const consumer = kafka.consumer({ groupId: CLIENT_ID });

  await withRetry('Kafka producer connection', () => producer.connect());
  await withRetry('Kafka consumer start', () => startConsumer(consumer));

  return {
    publish: (event) => publish(producer, event),
    disconnect: async () => {
      await consumer.disconnect();
      await producer.disconnect();
    },
  };
}
