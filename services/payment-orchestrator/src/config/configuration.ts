export default () => ({
  app: {
    nodeEnv: process.env.NODE_ENV,
    port: Number(process.env.PORT),
  },
  database: {
    url: process.env.DATABASE_URL,
    schema: process.env.DB_SCHEMA,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  kafka: {
    broker: process.env.KAFKA_BROKER,
    clientId: process.env.KAFKA_CLIENT_ID,
    attemptEventsTopic: process.env.KAFKA_TOPIC_ATTEMPT_EVENTS,
    completedTopic: process.env.KAFKA_TOPIC_COMPLETED,
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL,
    outboxExchange: process.env.RABBITMQ_OUTBOX_EXCHANGE,
    verificationExchange: process.env.RABBITMQ_VERIFICATION_EXCHANGE,
    webhookExchange: process.env.RABBITMQ_WEBHOOK_EXCHANGE,
  },
  internalApiKey: process.env.INTERNAL_API_KEY,
  gatewayTimeoutMs: Number(process.env.GATEWAY_TIMEOUT_MS),
  experimentService: {
    url: process.env.EXPERIMENT_SERVICE_URL,
    timeoutMs: Number(process.env.EXPERIMENT_SERVICE_TIMEOUT_MS),
  },
});
