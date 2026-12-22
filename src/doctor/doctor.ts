import { Schema } from 'mongoose';
import { z } from 'zod';
import { LANGUAGES, type Language } from '../languages.js';

const text = (max: number) => z.string().trim().min(1).max(max);

/** English is required, because it is shown when a translation is missing. */
const translated = z.strictObject({
  en: text(200),
  ...(Object.fromEntries(
    LANGUAGES.filter((language) => language !== 'en').map((language) => [
      language,
      text(200).optional(),
    ]),
  ) as Record<Exclude<Language, 'en'>, z.ZodOptional<z.ZodString>>),
});

export const doctorSchema = z.strictObject({
  name: text(200),
  speciality: translated.optional(),
  phone: text(50).optional(),
  email: z.email().optional(),
  website: z.url({ protocol: /^https$/ }).optional(),
  practices: z
    .array(
      z.strictObject({
        name: text(200).optional(),
        address: text(500),
        phone: text(50).optional(),
      }),
    )
    .max(10)
    .default([]),
});

export type Doctor = z.infer<typeof doctorSchema>;

/** What the apps and the website receive, in one language. */
export interface PublicDoctor {
  name: string;
  speciality: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  practices: { name: string | null; address: string; phone: string | null }[];
  photoUrl: string | null;
}

export const DOCTOR = 'Doctor';
export const DOCTOR_PHOTO = 'DoctorPhoto';

/** There is one doctor, so each collection holds one document. */
export const ONLY = 'doctor';

export type StoredDoctor = Doctor & { _id: string };
export const doctorDbSchema = new Schema<StoredDoctor>(
  {
    _id: String,
    name: { type: String, required: true },
    speciality: Object.fromEntries(
      LANGUAGES.map((language) => [language, String]),
    ),
    phone: String,
    email: String,
    website: String,
    practices: [{ _id: false, name: String, address: String, phone: String }],
  },
  { versionKey: false },
);

export interface StoredPhoto {
  _id: string;
  /** WebP image. */
  data: Buffer;
  /** Changes with the image, so that its address does too. */
  version: string;
}
export const doctorPhotoDbSchema = new Schema<StoredPhoto>(
  {
    _id: String,
    data: { type: Buffer, required: true },
    version: { type: String, required: true },
  },
  { versionKey: false },
);
