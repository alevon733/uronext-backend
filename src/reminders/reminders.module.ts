import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PushModule } from '../push/push.module.js';
import { ReminderDispatcher } from './reminder-dispatcher.js';
import { REMINDER_PLAN, reminderPlanSchema } from './reminder-plan.js';
import { RemindersController } from './reminders.controller.js';
import { RemindersService } from './reminders.service.js';

@Module({
  imports: [
    PushModule,
    MongooseModule.forFeature([
      { name: REMINDER_PLAN, schema: reminderPlanSchema },
    ]),
  ],
  controllers: [RemindersController],
  providers: [RemindersService, ReminderDispatcher],
})
export class RemindersModule {}
