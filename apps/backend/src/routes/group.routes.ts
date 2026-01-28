import { Router } from 'express';
import { z } from 'zod';
import {
  PERMISSIONS,
  appointAdminSchema,
  auditQuerySchema,
  contributionQuerySchema,
  createCategorySchema,
  createContributionPeriodSchema,
  createGroupSchema,
  createInvitationSchema,
  createPaymentRequestSchema,
  expenseQuerySchema,
  exportReportQuerySchema,
  objectIdSchema,
  pageQuerySchema,
  paymentRequestFilterSchema,
  postAdjustmentSchema,
  recordContributionSchema,
  recordExpenseSchema,
  reportQuerySchema,
  reverseTransactionSchema,
  reviewPaymentRequestSchema,
  revokeAdminSchema,
  transactionQuerySchema,
  transferOwnershipSchema,
  updateCategorySchema,
  updateContributionPeriodSchema,
  updateGroupSchema,
  updateMemberSchema,
} from '@hostelmate/shared';
import {
  create as createGroup,
  dashboard,
  detail,
  list as listGroups,
  memberDetail,
  members,
  remove as removeMember,
  auditLogs,
  update as updateGroup,
  updateMemberSettings,
} from '../controllers/group.controller';
import {
  appoint,
  overview as adminOverview,
  revoke as revokeAdminHandler,
  transfer,
} from '../controllers/admin.controller';
import {
  create as createInvitation,
  list as listInvitations,
  revoke as revokeInvitation,
} from '../controllers/invitation.controller';
import {
  adjust,
  get as getWallet,
  verify as verifyWallet,
} from '../controllers/wallet.controller';
import {
  closePeriod,
  contributionDetail,
  contributions,
  createPeriod,
  periodDetail,
  periods,
  record,
  reverse as reverseContribution,
  updatePeriod,
} from '../controllers/contribution.controller';
import {
  cancel as cancelPaymentRequest,
  create as createPaymentRequest,
  list as listPaymentRequests,
  review as reviewPaymentRequest,
} from '../controllers/paymentRequest.controller';
import {
  create as createExpense,
  detail as expenseDetail,
  list as listExpenses,
  reverse as reverseExpense,
} from '../controllers/expense.controller';
import {
  create as createCategory,
  list as listCategories,
  update as updateCategory,
} from '../controllers/category.controller';
import { detail as transactionDetail, list as transactions } from '../controllers/transaction.controller';
import { download, summary } from '../controllers/report.controller';
import { requireGroupMember, requireOwner, requirePermission } from '../middleware/group';
import { requireIdempotencyKey } from '../middleware/idempotency';
import { writeLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

const memberParams = z.object({ userId: objectIdSchema });
const invitationParams = z.object({ invitationId: objectIdSchema });
const periodParams = z.object({ periodId: objectIdSchema });
const contributionParams = z.object({ contributionId: objectIdSchema });
const requestParams = z.object({ requestId: objectIdSchema });
const expenseParams = z.object({ expenseId: objectIdSchema });
const categoryParams = z.object({ categoryId: objectIdSchema });
const transactionParams = z.object({ transactionId: objectIdSchema });

router.get('/', asyncHandler(listGroups));
router.post(
  '/',
  writeLimiter,
  validate({ body: createGroupSchema }),
  asyncHandler(createGroup),
);

const scoped = Router({ mergeParams: true });

scoped.get('/', asyncHandler(detail));
scoped.patch(
  '/',
  writeLimiter,
  requirePermission(PERMISSIONS.manageGroupSettings),
  validate({ body: updateGroupSchema }),
  asyncHandler(updateGroup),
);
scoped.get('/dashboard', asyncHandler(dashboard));

scoped.get('/members', asyncHandler(members));
scoped.get(
  '/members/:userId',
  validate({ params: memberParams }),
  asyncHandler(memberDetail),
);
scoped.patch(
  '/members/:userId',
  writeLimiter,
  requirePermission(PERMISSIONS.manageMemberSettings),
  validate({ params: memberParams, body: updateMemberSchema }),
  asyncHandler(updateMemberSettings),
);
scoped.delete(
  '/members/:userId',
  writeLimiter,
  requirePermission(PERMISSIONS.removeMembers),
  validate({ params: memberParams }),
  asyncHandler(removeMember),
);
scoped.get(
  '/audit-logs',
  requirePermission(PERMISSIONS.viewAuditLog),
  validate({ query: auditQuerySchema }),
  asyncHandler(auditLogs),
);

scoped.get('/admins', requirePermission(PERMISSIONS.appointTemporaryAdmin), asyncHandler(adminOverview));
scoped.post(
  '/admins',
  writeLimiter,
  requirePermission(PERMISSIONS.appointTemporaryAdmin),
  validate({ body: appointAdminSchema }),
  asyncHandler(appoint),
);
scoped.post(
  '/admins/revoke',
  writeLimiter,
  requirePermission(PERMISSIONS.revokeAdmin),
  validate({ body: revokeAdminSchema }),
  asyncHandler(revokeAdminHandler),
);
scoped.post(
  '/ownership-transfer',
  writeLimiter,
  requirePermission(PERMISSIONS.transferOwnership),
  validate({ body: transferOwnershipSchema }),
  asyncHandler(transfer),
);

scoped.get(
  '/invitations',
  requirePermission(PERMISSIONS.inviteMembers),
  asyncHandler(listInvitations),
);
scoped.post(
  '/invitations',
  writeLimiter,
  requirePermission(PERMISSIONS.inviteMembers),
  validate({ body: createInvitationSchema }),
  asyncHandler(createInvitation),
);
scoped.delete(
  '/invitations/:invitationId',
  writeLimiter,
  requirePermission(PERMISSIONS.inviteMembers),
  validate({ params: invitationParams }),
  asyncHandler(revokeInvitation),
);

scoped.get('/wallet', requirePermission(PERMISSIONS.viewWallet), asyncHandler(getWallet));
scoped.get('/wallet/verify', requireOwner, asyncHandler(verifyWallet));
scoped.post(
  '/wallet/adjustments',
  writeLimiter,
  requirePermission(PERMISSIONS.adjustLedger),
  requireIdempotencyKey,
  validate({ body: postAdjustmentSchema }),
  asyncHandler(adjust),
);

scoped.get('/periods', asyncHandler(periods));
scoped.post(
  '/periods',
  writeLimiter,
  requirePermission(PERMISSIONS.manageContributionPeriods),
  validate({ body: createContributionPeriodSchema }),
  asyncHandler(createPeriod),
);
scoped.get(
  '/periods/:periodId',
  validate({ params: periodParams }),
  asyncHandler(periodDetail),
);
scoped.patch(
  '/periods/:periodId',
  writeLimiter,
  requirePermission(PERMISSIONS.manageContributionPeriods),
  validate({ params: periodParams, body: updateContributionPeriodSchema }),
  asyncHandler(updatePeriod),
);
scoped.post(
  '/periods/:periodId/close',
  writeLimiter,
  requirePermission(PERMISSIONS.manageContributionPeriods),
  validate({ params: periodParams }),
  asyncHandler(closePeriod),
);

scoped.get(
  '/contributions',
  validate({ query: contributionQuerySchema }),
  asyncHandler(contributions),
);
scoped.post(
  '/contributions',
  writeLimiter,
  requirePermission(PERMISSIONS.recordContribution),
  requireIdempotencyKey,
  validate({ body: recordContributionSchema }),
  asyncHandler(record),
);
scoped.get(
  '/contributions/:contributionId',
  validate({ params: contributionParams }),
  asyncHandler(contributionDetail),
);
scoped.post(
  '/contributions/:contributionId/reverse',
  writeLimiter,
  requirePermission(PERMISSIONS.reverseOwnTransaction),
  requireIdempotencyKey,
  validate({ params: contributionParams, body: reverseTransactionSchema }),
  asyncHandler(reverseContribution),
);

scoped.get(
  '/payment-requests',
  validate({ query: paymentRequestFilterSchema.merge(pageQuerySchema) }),
  asyncHandler(listPaymentRequests),
);
scoped.post(
  '/payment-requests',
  writeLimiter,
  requirePermission(PERMISSIONS.submitPaymentRequest),
  requireIdempotencyKey,
  validate({ body: createPaymentRequestSchema }),
  asyncHandler(createPaymentRequest),
);
scoped.post(
  '/payment-requests/:requestId/review',
  writeLimiter,
  requirePermission(PERMISSIONS.approvePayments),
  requireIdempotencyKey,
  validate({ params: requestParams, body: reviewPaymentRequestSchema }),
  asyncHandler(reviewPaymentRequest),
);
scoped.post(
  '/payment-requests/:requestId/cancel',
  writeLimiter,
  validate({ params: requestParams }),
  asyncHandler(cancelPaymentRequest),
);

scoped.get('/expenses', validate({ query: expenseQuerySchema }), asyncHandler(listExpenses));
scoped.post(
  '/expenses',
  writeLimiter,
  requirePermission(PERMISSIONS.recordExpense),
  requireIdempotencyKey,
  validate({ body: recordExpenseSchema }),
  asyncHandler(createExpense),
);
scoped.get(
  '/expenses/:expenseId',
  validate({ params: expenseParams }),
  asyncHandler(expenseDetail),
);
scoped.post(
  '/expenses/:expenseId/reverse',
  writeLimiter,
  requirePermission(PERMISSIONS.reverseOwnTransaction),
  requireIdempotencyKey,
  validate({ params: expenseParams, body: reverseTransactionSchema }),
  asyncHandler(reverseExpense),
);

scoped.get('/categories', asyncHandler(listCategories));
scoped.post(
  '/categories',
  writeLimiter,
  requirePermission(PERMISSIONS.manageCategories),
  validate({ body: createCategorySchema }),
  asyncHandler(createCategory),
);
scoped.patch(
  '/categories/:categoryId',
  writeLimiter,
  requirePermission(PERMISSIONS.manageCategories),
  validate({ params: categoryParams, body: updateCategorySchema }),
  asyncHandler(updateCategory),
);

scoped.get(
  '/transactions',
  validate({ query: transactionQuerySchema }),
  asyncHandler(transactions),
);
scoped.get(
  '/transactions/:transactionId',
  validate({ params: transactionParams }),
  asyncHandler(transactionDetail),
);

scoped.get('/reports', validate({ query: reportQuerySchema }), asyncHandler(summary));
scoped.get(
  '/reports/summary',
  validate({ query: reportQuerySchema }),
  asyncHandler(summary),
);
scoped.get(
  '/reports/export',
  requirePermission(PERMISSIONS.exportReports),
  validate({ query: exportReportQuerySchema }),
  asyncHandler(download),
);

router.use('/:groupId', requireGroupMember, scoped);

export default router;
