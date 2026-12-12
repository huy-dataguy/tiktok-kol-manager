import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import { AppModule } from './app.module';
import { env } from './config/env';
import { AllExceptionsFilter } from './common/exception.filter';
import { EnvelopeInterceptor } from './common/envelope.interceptor';

async function bootstrap() {
  if (env.NODE_ENV === 'production' && env.JWT_SECRET.includes('dev-only')) {
    throw new Error('JWT_SECRET phải được đổi trước khi chạy production');
  }

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: true }),
  );

  await app.register(fastifyCookie as never);
  await app.register(fastifyCors as never, {
    origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new EnvelopeInterceptor());
  app.enableShutdownHooks();

  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  console.log(`API listening on http://localhost:${env.PORT}/api`);
}

void bootstrap();
