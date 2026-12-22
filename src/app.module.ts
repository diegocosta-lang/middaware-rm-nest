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
import { SensediaModule } from './sensedia/sensedia.module';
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
    SensediaModule,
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
        { path: 'middleware-api/{*path}', method: RequestMethod.ALL },
        // Swagger UI é público (não exige API_KEY nem passa pelo proxy RM)
        { path: 'docs', method: RequestMethod.ALL },
        { path: 'docs/{*path}', method: RequestMethod.ALL },
        { path: 'docs-json', method: RequestMethod.ALL },
        { path: 'docs-yaml', method: RequestMethod.ALL },
      )
      .forRoutes('{*path}');
  }
}
