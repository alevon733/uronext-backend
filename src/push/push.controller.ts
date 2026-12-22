import { Controller, Get, Inject } from '@nestjs/common';
import { CONFIG, type Config } from '../config.js';

@Controller('v1/push')
export class PushController {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  @Get('key')
  key() {
    return { publicKey: this.config.VAPID_PUBLIC_KEY };
  }
}
