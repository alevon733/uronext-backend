import { type DynamicModule, Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CONFIG, type Config } from './config.js';
import { DoctorModule } from './doctor/doctor.module.js';
import { HealthController } from './health.controller.js';
import { RemindersModule } from './reminders/reminders.module.js';

@Global()
@Module({})
export class AppModule {
  static register(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [
        MongooseModule.forRoot(config.MONGODB_URI),
        // Per address and endpoint. Generous, because the patients in one
        // clinic can share an address.
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
        DoctorModule,
        RemindersModule,
      ],
      controllers: [HealthController],
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
      exports: [CONFIG],
    };
  }
}
