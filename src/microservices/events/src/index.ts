import { loadConfig } from './config.js';
import { connectBroker } from './kafka.js';
import { createEventsServer } from './server.js';

const config = loadConfig(process.env);

// Сигнал останавливает процесс, пока не будет подключен брокер Kafka
let shutdown = async (): Promise<void> => {};

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    console.log(`Received ${signal}, shutting down`);
    shutdown()
      .catch((error: Error) => console.error(`Shutdown failed: ${error.message}`))
      .finally(() => process.exit(0));
  });
}

const broker = await connectBroker(config.kafkaBrokers);
const server = createEventsServer(broker);

shutdown = async () => {
  server.close();
  server.closeIdleConnections();
  await broker.disconnect();
};

server.listen(config.port, () => {
  console.log(`Events service listening on port ${config.port}`);
});
