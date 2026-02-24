import type {
  AuthSessionDTO,
  LoginInput,
  RegisterInput,
  SessionDTO,
  UserDTO,
} from '@hostelmate/shared';
import {
  deleteData,
  getData,
  patchData,
  postData,
} from '@/lib/api';

export interface OkPayload {
  success: true;
  message?: string;
  updated?: number;
}

export const authApi = {
  login(input: LoginInput) {
    return postData<AuthSessionDTO>('/auth/login', input);
  },
  register(input: RegisterInput) {
    return postData<AuthSessionDTO>('/auth/register', input);
  },
  logout(refreshToken: string) {
    return postData<OkPayload>('/auth/logout', { refreshToken });
  },
  me() {
    return getData<UserDTO>('/users/me');
  },
  updateProfile(input: { name?: string; phone?: string; avatarUrl?: string }) {
    return patchData<UserDTO>('/users/me', input);
  },
  changePassword(input: { currentPassword: string; newPassword: string }) {
    return postData<AuthSessionDTO>('/auth/change-password', input);
  },
  forgotPassword(email: string) {
    return postData<{ success: true; message: string; devResetToken?: string }>(
      '/auth/forgot-password',
      { email },
    );
  },
  resetPassword(input: { token: string; password: string }) {
    return postData<OkPayload>('/auth/reset-password', input);
  },
  sessions() {
    return getData<SessionDTO[]>('/auth/sessions');
  },
  revokeSession(familyId: string) {
    return deleteData<OkPayload>(`/auth/sessions/${encodeURIComponent(familyId)}`);
  },
  revokeAllSessions() {
    return deleteData<OkPayload>('/auth/sessions');
  },
  deleteAccount() {
    return deleteData<OkPayload>('/auth/account');
  },
  registerPushToken(input: { token: string; platform?: string; deviceId?: string }) {
    return postData<{ success: true }>('/users/push-token', input);
  },
};
