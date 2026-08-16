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
    consumerGroup: process.env.KAFKA_CONSUMER_GROUP,
    attemptEventsTopic: process.env.KAFKA_TOPIC_ATTEMPT_EVENTS,
    completedTopic: process.env.KAFKA_TOPIC_COMPLETED,
  },
  internalApiKey: process.env.INTERNAL_API_KEY,
  guardrails: {
    minSamples: Number(process.env.EXPERIMENT_GUARDRAIL_MIN_SAMPLES),
    maxSuccessDrop: Number(process.env.EXPERIMENT_GUARDRAIL_MAX_SUCCESS_DROP),
    maxLatencyMultiplier: Number(process.env.EXPERIMENT_GUARDRAIL_MAX_LATENCY_MULTIPLIER),
  },
});
