import { Schema, model } from 'mongoose';

export interface IPushToken {
  token: string;
  platform?: string;
  deviceId?: string;
  updatedAt: Date;
}

export interface IUser {
  name: string;
  username: string;
  email: string;
  phone?: string | null;
  passwordHash: string;
  avatarUrl?: string | null;
  pushTokens: IPushToken[];
  passwordResetTokenHash?: string | null;
  passwordResetExpiresAt?: Date | null;
  passwordUpdatedAt?: Date | null;
  lastLoginAt?: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const pushTokenSchema = new Schema<IPushToken>(
  {
    token: { type: String, required: true, trim: true },
    platform: { type: String, trim: true },
    deviceId: { type: String, trim: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: null },
    passwordHash: { type: String, required: true, select: false },
    avatarUrl: { type: String, trim: true, default: null },
    pushTokens: { type: [pushTokenSchema], default: [] },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null, select: false },
    passwordUpdatedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const User = model<IUser>('User', userSchema);
