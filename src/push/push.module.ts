import { Module } from '@nestjs/common';
import { CONFIG, type Config } from '../config.js';
import { PushController } from './push.controller.js';
import { PushSender } from './push-sender.js';

@Module({
  controllers: [PushController],
  providers: [
    {
      provide: PushSender,
      inject: [CONFIG],
      useFactory: (config: Config) =>
        new PushSender({
          publicKey: config.VAPID_PUBLIC_KEY,
          privateKey: config.VAPID_PRIVATE_KEY,
          subject: config.VAPID_SUBJECT,
        }),
    },
  ],
  exports: [PushSender],
})
export class PushModule {}
