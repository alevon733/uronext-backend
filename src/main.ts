import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';
import { configureApp } from './setup.js';

const config = loadConfig(process.env);
const app = await NestFactory.create(AppModule.register(config), {
  bodyParser: false,
});
await configureApp(app, config).listen(config.PORT);
