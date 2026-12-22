import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Put,
} from '@nestjs/common';
import {
  reminderIdSchema,
  reminderRequestSchema,
  type ReminderRequest,
} from './reminder-request.js';
import { RemindersService } from './reminders.service.js';

@Controller('v1/reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  @Put(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  save(
    @Param('id', { schema: reminderIdSchema }) id: string,
    @Body({ schema: reminderRequestSchema }) request: ReminderRequest,
  ): Promise<void> {
    return this.reminders.save(id, request);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', { schema: reminderIdSchema }) id: string): Promise<void> {
    return this.reminders.remove(id);
  }
}
