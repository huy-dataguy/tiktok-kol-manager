import 'reflect-metadata';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import { AppModule } from './app.module';
import { env } from './config/env';
import { AllExceptionsFilter } from './common/exception.filter';
import { EnvelopeInterceptor } from './common/envelope.interceptor';

/**
 * Vercel serverless entrypoint.
 *
 * The Nest app is created once per lambda instance and reused across warm
 * invocations. Vercel rewrites `/api/*` to this function while keeping the
 * original request URL, so Fastify (with the `api` global prefix) routes the
 * request exactly like `main.ts` does locally.
 */
let appPromise: Promise<NestFastifyApplication> | null = null;

async function createApp(): Promise<NestFastifyApplication> {
  if (env.NODE_ENV === 'production' && env.JWT_SECRET.includes('dev-only')) {
    throw new Error('JWT_SECRET phải được đổi trước khi chạy production');
  }

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    // skipMiddie: the app only uses Fastify plugins, never Express-style
    // `app.use()` middleware. Registering @fastify/middie pulls an ESM-only
    // path-to-regexp that Vercel's Node loader cannot require().
    new FastifyAdapter({ trustProxy: true, skipMiddie: true } as never),
    { logger: ['error', 'warn'] },
  );

  await app.register(fastifyCookie as never);
  await app.register(fastifyCors as never, {
    origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new EnvelopeInterceptor());

  // No listen() in serverless: init() registers the routes, ready() opens the
  // Fastify instance so it can serve the request passed by Vercel.
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const app = await (appPromise ??= createApp());
  const instance = app.getHttpAdapter().getInstance();
  instance.server.emit('request', request, response);
}
