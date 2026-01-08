import { z } from 'zod';
import {
  ADMIN_APPOINTMENT_TYPES,
  CONTRIBUTION_PERIOD_TYPES,
  CURRENCIES,
  EXPORT_FORMATS,
  PAYMENT_METHODS,
  PAYMENT_REQUEST_STATUSES,
} from './constants';
import { parseMoneyToMinor } from './money';

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{24}$/i, 'Invalid identifier');

const currencyCodes = CURRENCIES.map((currency) => currency.code);
export const currencySchema = z.enum(currencyCodes as [string, ...string[]]);

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(24, 'Username must be 24 characters or fewer')
  .regex(/^[a-zA-Z0-9_]+$/, 'Use letters, numbers and underscores only')
  .transform((value) => value.toLowerCase());

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be 72 characters or fewer')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(160);

const isoDateString = z
  .string()
  .min(1, 'Date is required')
  .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Enter a valid date');

const reasonSchema = z
  .string()
  .trim()
  .min(5, 'Please give a reason (at least 5 characters)')
  .max(500);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  username: usernameSchema,
  email: emailSchema,
  phone: z.string().trim().max(24).optional().or(z.literal('')),
  password: passwordSchema,
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or username'),
  password: z.string().min(1, 'Password is required'),
  deviceName: z.string().trim().max(80).optional(),
  platform: z.string().trim().max(40).optional(),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(6, 'Enter the reset code from your email').max(100),
  password: passwordSchema,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(24).optional().or(z.literal('')),
  avatarUrl: z.string().url().optional().or(z.literal('')),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: passwordSchema,
});

export const pushTokenSchema = z.object({
  token: z.string().trim().min(8).max(300),
  platform: z.enum(['ios', 'android', 'web']).optional(),
  deviceId: z.string().trim().max(120).optional(),
});

export const groupSettingsSchema = z
  .object({
    monthlyContributionMinor: z.number().int().min(0).max(1_000_000_000_00).optional(),
    weeklyContributionMinor: z.number().int().min(0).max(1_000_000_000_00).optional(),
    contributionDeadlineDay: z.number().int().min(1).max(28).optional(),
    weekStartsOn: z.enum(['monday', 'sunday']).optional(),
    memberReportExport: z.boolean().optional(),
    adminReportExport: z.boolean().optional(),
    receiptRequiredAboveMinor: z.number().int().min(0).optional(),
    notifications: z
      .object({
        onExpense: z.boolean().optional(),
        onContribution: z.boolean().optional(),
        deadlineReminders: z.boolean().optional(),
        onAdminChange: z.boolean().optional(),
        onMemberJoin: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Hostel name is required').max(60),
  description: z.string().trim().max(240).optional().or(z.literal('')),
  currency: currencySchema.default('PKR'),
  monthlyContributionMinor: z
    .number()
    .int('Amount must be a whole number of paisa')
    .min(0)
    .max(1_000_000_000_00)
    .optional(),
  contributionDeadlineDay: z.number().int().min(1).max(28).optional(),
});

export const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional().or(z.literal('')),
  avatarUrl: z.string().url().optional().or(z.literal('')),
  currency: currencySchema.optional(),
  settings: groupSettingsSchema.optional(),
});

export const createInvitationSchema = z.object({
  role: z.enum(['MEMBER', 'ADMIN']).default('MEMBER'),
  expiresInDays: z.number().int().min(1).max(30).default(14),
  maxUses: z.number().int().min(1).max(20).default(6),
});

export const joinGroupSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, 'Enter the invite code')
    .max(12, 'Invite codes are up to 10 characters')
    .regex(/^[A-Z0-9]+$/, 'Invalid invite code'),
});

export const updateMemberSchema = z
  .object({
    nickname: z.string().trim().max(40).optional().or(z.literal('')),
    contributionOverrideMinor: z.number().int().min(0).nullable().optional(),
    status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  })
  .strict();

export const contributionOverrideSchema = z.object({
  memberId: objectIdSchema,
  amountMinor: z.number().int().min(0),
});

export const createContributionPeriodSchema = z
  .object({
    title: z.string().trim().min(2, 'Title is required').max(80),
    defaultAmountMinor: z.number().int().positive('Enter an amount greater than zero'),
    periodType: z.enum(CONTRIBUTION_PERIOD_TYPES).default('MONTHLY'),
    startsAt: isoDateString,
    deadline: isoDateString,
    overrides: z.array(contributionOverrideSchema).max(50).optional(),
    notifyMembers: z.boolean().optional().default(true),
  })
  .refine((data) => new Date(data.deadline).getTime() >= new Date(data.startsAt).getTime(), {
    message: 'Deadline must be after the start date',
    path: ['deadline'],
  });

export const updateContributionPeriodSchema = z.object({
  title: z.string().trim().min(2).max(80).optional(),
  deadline: isoDateString.optional(),
  status: z.enum(['OPEN', 'CLOSED']).optional(),
});

export const recordContributionSchema = z.object({
  memberId: objectIdSchema,
  periodId: objectIdSchema.optional().nullable(),
  amountMinor: z.number().int().positive('Enter an amount greater than zero'),
  paymentMethod: z.enum(PAYMENT_METHODS),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  occurredAt: isoDateString.optional(),
  receiptUrl: z.string().url().optional().or(z.literal('')),
});

export const createPaymentRequestSchema = z.object({
  periodId: objectIdSchema.optional().nullable(),
  amountMinor: z.number().int().positive('Enter an amount greater than zero'),
  paymentMethod: z.enum(PAYMENT_METHODS),
  note: z.string().trim().max(300).optional().or(z.literal('')),
  proofUrl: z.string().url().optional().or(z.literal('')),
});

export const reviewPaymentRequestSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(300).optional().or(z.literal('')),
  occurredAt: isoDateString.optional(),
});

export const paymentRequestFilterSchema = z.object({
  status: z.enum(PAYMENT_REQUEST_STATUSES).optional(),
  memberId: objectIdSchema.optional(),
});

export const recordExpenseSchema = z.object({
  amountMinor: z.number().int().positive('Enter an amount greater than zero'),
  categoryId: objectIdSchema,
  description: z.string().trim().min(2, 'Add a short description').max(300),
  purchasedAt: isoDateString,
  purchasedById: objectIdSchema,
  receiptUrl: z.string().url().optional().or(z.literal('')),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(40),
  icon: z.string().trim().max(40).default('shopping-bag'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour such as #6C4EF6')
    .default('#6C4EF6'),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  isActive: z.boolean().optional(),
});

export const reverseTransactionSchema = z.object({ reason: reasonSchema });

export const postAdjustmentSchema = z.object({
  direction: z.enum(['IN', 'OUT']),
  amountMinor: z.number().int().positive('Enter an amount greater than zero'),
  reason: reasonSchema,
});

export const appointAdminSchema = z.object({
  memberId: objectIdSchema,
  appointmentType: z.enum(ADMIN_APPOINTMENT_TYPES),
  expiresAt: isoDateString.optional(),
  reason: z.string().trim().max(300).optional().or(z.literal('')),
});

export const revokeAdminSchema = z.object({
  memberId: objectIdSchema,
  reason: reasonSchema,
});

export const transferOwnershipSchema = z.object({
  memberId: objectIdSchema,
  confirmText: z.literal('TRANSFER OWNERSHIP', {
    error: 'Type TRANSFER OWNERSHIP to confirm',
  }),
  reason: z.string().trim().max(300).optional().or(z.literal('')),
});

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const transactionQuerySchema = pageQuerySchema.extend({
  type: z.enum(['CONTRIBUTION', 'EXPENSE', 'ADJUSTMENT', 'REVERSAL']).optional(),
  direction: z.enum(['IN', 'OUT']).optional(),
  categoryId: objectIdSchema.optional(),
  memberId: objectIdSchema.optional(),
  from: isoDateString.optional(),
  to: isoDateString.optional(),
  q: z.string().trim().max(120).optional(),
  status: z.enum(['POSTED', 'REVERSED']).optional(),
  sort: z.enum(['newest', 'oldest', 'amount_desc', 'amount_asc']).default('newest'),
});

export const contributionQuerySchema = pageQuerySchema.extend({
  memberId: objectIdSchema.optional(),
  periodId: objectIdSchema.optional(),
  status: z.enum(['POSTED', 'REVERSED']).optional(),
  from: isoDateString.optional(),
  to: isoDateString.optional(),
});

export const expenseQuerySchema = transactionQuerySchema.pick({
  page: true,
  limit: true,
  categoryId: true,
  from: true,
  to: true,
  q: true,
});

export const reportQuerySchema = z.object({
  from: isoDateString.optional(),
  to: isoDateString.optional(),
  period: z.enum(['week', 'month', 'last_month', 'custom']).optional(),
  groupBy: z.enum(['day', 'week', 'month']).optional(),
});

export const exportReportQuerySchema = reportQuerySchema.extend({
  format: z.enum(EXPORT_FORMATS).default('csv'),
});

export const auditQuerySchema = pageQuerySchema;

export const notificationQuerySchema = pageQuerySchema.extend({
  unread: z.coerce.boolean().optional(),
});

export const amountTextSchema = z
  .string()
  .trim()
  .min(1, 'Enter an amount')
  .transform((value, ctx) => {
    const minor = parseMoneyToMinor(value);
    if (minor === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid amount' });
      return z.NEVER;
    }
    return minor;
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type InviteInput = z.infer<typeof createInvitationSchema>;
export type RecordContributionInput = z.infer<typeof recordContributionSchema>;
export type RecordExpenseInput = z.infer<typeof recordExpenseSchema>;
export type CreatePeriodInput = z.infer<typeof createContributionPeriodSchema>;
export type CreatePaymentRequestInput = z.infer<typeof createPaymentRequestSchema>;
export type AppointAdminInput = z.infer<typeof appointAdminSchema>;
export type TransactionQueryInput = z.infer<typeof transactionQuerySchema>;
export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
