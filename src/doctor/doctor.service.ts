import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { CONFIG, type Config } from '../config.js';
import type { Language } from '../languages.js';
import {
  DOCTOR,
  DOCTOR_PHOTO,
  ONLY,
  type Doctor,
  type PublicDoctor,
  type StoredDoctor,
  type StoredPhoto,
} from './doctor.js';

const PHOTO_SIZE = 800;

@Injectable()
export class DoctorService {
  constructor(
    @InjectModel(DOCTOR) private readonly doctors: Model<StoredDoctor>,
    @InjectModel(DOCTOR_PHOTO) private readonly photos: Model<StoredPhoto>,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async find(language: Language): Promise<PublicDoctor | null> {
    const [doctor, photo] = await Promise.all([
      this.doctors.findById(ONLY).lean(),
      this.photos.findById(ONLY).select('version').lean(),
    ]);
    if (!doctor) return null;
    const { name, speciality, phone, email, website, practices } = doctor;
    return {
      name,
      speciality: speciality?.[language] ?? speciality?.en ?? null,
      phone: phone ?? null,
      email: email ?? null,
      website: website ?? null,
      practices: practices.map((practice) => ({
        name: practice.name ?? null,
        address: practice.address,
        phone: practice.phone ?? null,
      })),
      photoUrl: photo
        ? `${this.config.PUBLIC_URL}/v1/doctor/photo?v=${photo.version}`
        : null,
    };
  }

  async save(doctor: Doctor): Promise<void> {
    await this.doctors.replaceOne({ _id: ONLY }, doctor, { upsert: true });
  }

  async findPhoto(): Promise<Buffer | null> {
    const photo = await this.photos.findById(ONLY);
    return photo?.data ?? null;
  }

  /** Re-encoding also removes hidden data, such as where a photo was taken. */
  async savePhoto(original: Buffer): Promise<void> {
    let data: Buffer;
    try {
      const image = sharp(original);
      const { format } = await image.metadata();
      if (format === 'svg') throw new Error('Not a photo');
      data = await image
        .rotate()
        .resize(PHOTO_SIZE, PHOTO_SIZE, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      throw new BadRequestException('Send a JPEG, PNG or WebP image');
    }
    const version = createHash('sha256')
      .update(data)
      .digest('hex')
      .slice(0, 16);
    await this.photos.replaceOne(
      { _id: ONLY },
      { data, version },
      { upsert: true },
    );
  }
}
