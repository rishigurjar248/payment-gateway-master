import * as Joi from 'joi';

export default Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().required(),
  DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }).required(),
  DB_SCHEMA: Joi.string().valid('metrics').required(),
  REDIS_URL: Joi.string().uri({ scheme: ['redis'] }).required(),
  KAFKA_BROKER: Joi.string().required(),
  KAFKA_CLIENT_ID: Joi.string().required(),
  KAFKA_CONSUMER_GROUP: Joi.string().required(),
  KAFKA_TOPIC_ATTEMPT_EVENTS: Joi.string().required(),
});
