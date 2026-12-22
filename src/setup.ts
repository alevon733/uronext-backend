import {
  StandardSchemaValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { Config } from './config.js';

const OWN_ORIGINS = /^https:\/\/([a-z0-9-]+\.)?uronext\.app$/;

/** Everything about HTTP that the server and the tests share. */
export function configureApp(
  nest: INestApplication,
  config: Config,
): INestApplication {
  const app = nest as NestExpressApplication;
  app.set('trust proxy', config.TRUST_PROXY);
  app.use(helmet());
  app.enableCors({
    origin: [OWN_ORIGINS, ...config.CORS_ORIGINS],
    methods: ['GET', 'PUT', 'DELETE'],
    maxAge: 86_400,
  });
  app.useBodyParser('json', { limit: '64kb' });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  return app;
}
