import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AsoModule } from './aso/aso.module';
import configuration from './config/configuration';
import { HealthController } from './health/health.controller';
import { RmProxyMiddleware } from './proxy/proxy.middleware';
import { ProxyAuthMiddleware } from './proxy/proxy-auth.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env'],
    }),
    AsoModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(ProxyAuthMiddleware, RmProxyMiddleware)
      .exclude(
        { path: 'health', method: RequestMethod.ALL },
        { path: '/', method: RequestMethod.GET },
        { path: 'middleware-api/(.*)', method: RequestMethod.ALL },
      )
      .forRoutes('*');
  }
}
