export interface Config {
  port: number;
  kafkaBrokers: string[];
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const brokers = (env.KAFKA_BROKERS ?? '')
    .split(',')
    .map((broker) => broker.trim())
    .filter(Boolean);

  if (brokers.length === 0) {
    throw new Error('Environment variable KAFKA_BROKERS is required');
  }

  return {
    port: Number(env.PORT ?? 8082),
    kafkaBrokers: brokers,
  };
}
