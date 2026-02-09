import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import {
  MAX_RECEIPT_BYTES,
  RECEIPT_MIME_TYPES,
  type UploadDTO,
} from '@hostelmate/shared';
import { env } from '../config/env';
import { Errors } from '../utils/errors';

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'application/pdf': '.pdf',
};

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RECEIPT_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!RECEIPT_MIME_TYPES.includes(file.mimetype as (typeof RECEIPT_MIME_TYPES)[number])) {
      callback(Errors.badRequest('Upload a JPG, PNG, WEBP, HEIC image or a PDF.'));
      return;
    }
    callback(null, true);
  },
});

function localUploadDir(): string {
  return path.resolve(process.cwd(), 'uploads');
}

function hasSupportedSignature(file: Express.Multer.File): boolean {
  const bytes = file.buffer;
  switch (file.mimetype) {
    case 'image/jpeg':
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'image/png':
      return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/webp':
      return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    case 'image/heic': {
      const brand = bytes.toString('ascii', 8, 12);
      return bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp' &&
        ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand);
    }
    case 'application/pdf':
      return bytes.length >= 5 && bytes.toString('ascii', 0, 5) === '%PDF-';
    default:
      return false;
  }
}

async function saveLocally(file: Express.Multer.File): Promise<UploadDTO> {
  const directory = localUploadDir();
  await mkdir(directory, { recursive: true });
  const extension = EXTENSION_BY_MIME[file.mimetype] ?? '.bin';
  const filename = `${Date.now()}-${randomBytes(12).toString('hex')}${extension}`;
  await writeFile(path.join(directory, filename), file.buffer);
  const base = env.PUBLIC_API_URL.replace(/\/+$/, '');
  return {
    url: `${base}/uploads/${filename}`,
    publicId: null,
    provider: 'local',
    mimeType: file.mimetype,
    bytes: file.size,
  };
}

function uploadToCloudinary(
  file: Express.Multer.File,
  folder: string,
): Promise<UploadDTO> {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `hostelmate/${folder}`,
        resource_type: 'auto',
        use_filename: false,
        unique_filename: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(Errors.internal('The file could not be uploaded. Please retry.'));
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          provider: 'cloudinary',
          mimeType: file.mimetype,
          bytes: result.bytes ?? file.size,
        });
      },
    );
    stream.end(file.buffer);
  });
}

export async function storeUpload(
  file: Express.Multer.File | undefined,
  purpose: 'receipt' | 'avatar' | 'group-avatar' = 'receipt',
): Promise<UploadDTO> {
  if (!file) throw Errors.badRequest('Choose a file to upload.');
  if (!hasSupportedSignature(file)) {
    throw Errors.badRequest('The file contents do not match a supported image or PDF.');
  }
  if (purpose !== 'receipt' && file.mimetype === 'application/pdf') {
    throw Errors.badRequest('Profile photos must be an image.');
  }
  if (env.uploadDriver === 'cloudinary') {
    return uploadToCloudinary(file, purpose === 'receipt' ? 'receipts' : 'avatars');
  }
  return saveLocally(file);
}
