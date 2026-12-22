import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { raw, type Request, type Response } from 'express';
import { languageSchema, type Language } from '../languages.js';
import { AdminGuard } from './admin.guard.js';
import { doctorSchema, type Doctor, type PublicDoctor } from './doctor.js';
import { DoctorService } from './doctor.service.js';

const readImage = raw({ type: 'image/*', limit: '10mb' });

@Controller('v1/doctor')
export class DoctorController {
  constructor(private readonly doctor: DoctorService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  async find(
    @Query('lang', { schema: languageSchema.catch('en') }) language: Language,
  ): Promise<PublicDoctor> {
    const doctor = await this.doctor.find(language);
    if (!doctor) throw new NotFoundException();
    return doctor;
  }

  @Get('photo')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  async findPhoto(): Promise<StreamableFile> {
    const photo = await this.doctor.findPhoto();
    if (!photo) throw new NotFoundException();
    return new StreamableFile(photo, { type: 'image/webp' });
  }

  @Put()
  @UseGuards(AdminGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  save(@Body({ schema: doctorSchema }) doctor: Doctor): Promise<void> {
    return this.doctor.save(doctor);
  }

  @Put('photo')
  @UseGuards(AdminGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async savePhoto(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    // Read here rather than in middleware, so that only an admin can upload.
    await new Promise<void>((resolve, reject) =>
      readImage(request, response, (error?: unknown) =>
        error ? reject(error as Error) : resolve(),
      ),
    );
    await this.doctor.savePhoto(request.body as Buffer);
  }
}
