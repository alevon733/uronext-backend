import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { CONFIG, type Config } from '../config.js';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Lets through requests with `Authorization: Bearer <ADMIN_TOKEN>`. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization ?? '';
    const expected = `Bearer ${this.config.ADMIN_TOKEN}`;
    if (!timingSafeEqual(digest(header), digest(expected))) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
