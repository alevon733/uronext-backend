import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DoctorController } from './doctor.controller.js';
import {
  DOCTOR,
  DOCTOR_PHOTO,
  doctorDbSchema,
  doctorPhotoDbSchema,
} from './doctor.js';
import { DoctorService } from './doctor.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DOCTOR, schema: doctorDbSchema },
      { name: DOCTOR_PHOTO, schema: doctorPhotoDbSchema },
    ]),
  ],
  controllers: [DoctorController],
  providers: [DoctorService],
})
export class DoctorModule {}
