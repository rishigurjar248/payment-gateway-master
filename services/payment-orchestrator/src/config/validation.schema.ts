import * as Joi from 'joi';

export default Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().required(),
  DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }).required(),
  DB_SCHEMA: Joi.string().required(),
  REDIS_URL: Joi.string().uri({ scheme: ['redis'] }).required(),
  KAFKA_BROKER: Joi.string().required(),
  KAFKA_CLIENT_ID: Joi.string().required(),
  KAFKA_TOPIC_ATTEMPT_EVENTS: Joi.string().required(),
  KAFKA_TOPIC_COMPLETED: Joi.string().required(),
  RABBITMQ_URL: Joi.string().uri({ scheme: ['amqp', 'amqps'] }).required(),
  RABBITMQ_OUTBOX_EXCHANGE: Joi.string().required(),
  RABBITMQ_VERIFICATION_EXCHANGE: Joi.string().required(),
  RABBITMQ_WEBHOOK_EXCHANGE: Joi.string().required(),
  INTERNAL_API_KEY: Joi.string().min(16).required(),
  GATEWAY_TIMEOUT_MS: Joi.number().integer().positive().required(),
  EXPERIMENT_SERVICE_URL: Joi.string().uri().required(),
  EXPERIMENT_SERVICE_TIMEOUT_MS: Joi.number().integer().positive().required(),
});
