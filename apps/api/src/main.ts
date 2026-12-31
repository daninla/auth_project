import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { buildOpenApi } from './docs/openapi.js';
import { AppConfig } from './platform/config/config.js';
import { setupApp } from './setup-app.js';

const config = AppConfig.load(process.env);
const app = await NestFactory.create<NestExpressApplication>(AppModule.register(config), {
  bodyParser: false,
});
setupApp(app, config);
if (config.env.NODE_ENV !== 'production') {
  SwaggerModule.setup('api/v1/docs', app, () => buildOpenApi(app));
}
await app.listen(config.env.PORT);
