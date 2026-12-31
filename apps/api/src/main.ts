import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { AppConfig } from './platform/config/config.js';
import { setupApp } from './setup-app.js';

const config = AppConfig.load(process.env);
const app = await NestFactory.create<NestExpressApplication>(AppModule.register(config), {
  bodyParser: false,
});
setupApp(app, config);
await app.listen(config.env.PORT);
