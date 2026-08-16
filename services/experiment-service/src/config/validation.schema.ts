import * as Joi from 'joi';

export default Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().required(),
  DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }).required(),
  DB_SCHEMA: Joi.string().valid('experiments').required(),
  REDIS_URL: Joi.string().uri({ scheme: ['redis'] }).required(),
  KAFKA_BROKER: Joi.string().required(),
  KAFKA_CLIENT_ID: Joi.string().required(),
  KAFKA_CONSUMER_GROUP: Joi.string().required(),
  KAFKA_TOPIC_ATTEMPT_EVENTS: Joi.string().required(),
  KAFKA_TOPIC_COMPLETED: Joi.string().required(),
  INTERNAL_API_KEY: Joi.string().min(16).required(),
  EXPERIMENT_GUARDRAIL_MIN_SAMPLES: Joi.number().integer().positive().required(),
  EXPERIMENT_GUARDRAIL_MAX_SUCCESS_DROP: Joi.number().min(0).max(1).required(),
  EXPERIMENT_GUARDRAIL_MAX_LATENCY_MULTIPLIER: Joi.number().positive().required(),
});
