import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AsoModule } from './aso/aso.module';
import configuration from './config/configuration';
import { HealthController } from './health/health.controller';
import { RmProxyMiddleware } from './proxy/proxy.middleware';
import { ProxyAuthMiddleware } from './proxy/proxy-auth.middleware';
import { ProxyLimitsMiddleware } from './proxy/proxy-limits.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env'],
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 120,
      },
    ]),
    AsoModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(ProxyLimitsMiddleware, ProxyAuthMiddleware, RmProxyMiddleware)
      .exclude(
        { path: 'health', method: RequestMethod.ALL },
        { path: '/', method: RequestMethod.GET },
        { path: 'middleware-api/(.*)', method: RequestMethod.ALL },
      )
      .forRoutes('*');
  }
}
