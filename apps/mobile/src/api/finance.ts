import type {
  ContributionDTO,
  ContributionPeriodDTO,
  CreatePaymentRequestInput,
  CreatePeriodInput,
  ExpenseCategoryDTO,
  ExpenseDTO,
  PaymentRequestDTO,
  RecordContributionInput,
  RecordExpenseInput,
  ReportSummaryDTO,
  TransactionDTO,
  WalletDTO,
  WalletVerificationDTO,
} from '@hostelmate/shared';
import type { PaymentMethod, TransactionType } from '@hostelmate/shared';
import {
  getData,
  getPaginated,
  patchData,
  postData,
  type PaginatedData,
} from '@/lib/api';

export interface ContributionListFilters {
  page?: number;
  limit?: number;
  memberId?: string;
  periodId?: string;
  status?: 'POSTED' | 'REVERSED';
  from?: string;
  to?: string;
}

export interface TransactionListFilters {
  page?: number;
  limit?: number;
  type?: TransactionType;
  direction?: 'IN' | 'OUT';
  status?: 'POSTED' | 'REVERSED';
  categoryId?: string;
  memberId?: string;
  from?: string;
  to?: string;
  q?: string;
  sort?: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
}

export interface PaymentRequestFilters {
  page?: number;
  limit?: number;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  memberId?: string;
}

export interface RecordedContributionResult {
  contribution: ContributionDTO;
  replayed: boolean;
}

export interface RecordedExpenseResult {
  expense: ExpenseDTO;
  replayed: boolean;
}

export interface CreatedPaymentRequestResult {
  request: PaymentRequestDTO;
  replayed: boolean;
}

export interface PaymentReviewResult {
  request: PaymentRequestDTO;
  contribution: ContributionDTO | null;
  replayed: boolean;
}

export const walletApi = {
  get(groupId: string) {
    return getData<WalletDTO>(`/groups/${groupId}/wallet`);
  },
  verify(groupId: string) {
    return getData<WalletVerificationDTO>(`/groups/${groupId}/wallet/verify`);
  },
  adjust(
    groupId: string,
    input: { direction: 'IN' | 'OUT'; amountMinor: number; reason: string },
  ) {
    return postData<TransactionDTO>(`/groups/${groupId}/wallet/adjustments`, input);
  },
};

export const periodApi = {
  list(groupId: string) {
    return getData<ContributionPeriodDTO[]>(`/groups/${groupId}/periods`);
  },
  get(groupId: string, periodId: string) {
    return getData<ContributionPeriodDTO>(`/groups/${groupId}/periods/${periodId}`);
  },
  create(groupId: string, input: CreatePeriodInput) {
    return postData<ContributionPeriodDTO>(`/groups/${groupId}/periods`, input);
  },
  update(
    groupId: string,
    periodId: string,
    input: { title?: string; deadline?: string; status?: 'OPEN' | 'CLOSED' },
  ) {
    return patchData<ContributionPeriodDTO>(
      `/groups/${groupId}/periods/${periodId}`,
      input,
    );
  },
  close(groupId: string, periodId: string) {
    return postData<ContributionPeriodDTO>(
      `/groups/${groupId}/periods/${periodId}/close`,
    );
  },
};

export const contributionApi = {
  list(
    groupId: string,
    filters: ContributionListFilters = {},
  ): Promise<PaginatedData<ContributionDTO>> {
    return getPaginated<ContributionDTO>(`/groups/${groupId}/contributions`, {
      params: filters,
    });
  },
  get(groupId: string, contributionId: string) {
    return getData<ContributionDTO>(
      `/groups/${groupId}/contributions/${contributionId}`,
    );
  },
  record(groupId: string, input: RecordContributionInput) {
    return postData<RecordedContributionResult>(
      `/groups/${groupId}/contributions`,
      input,
    );
  },
  reverse(groupId: string, contributionId: string, reason: string) {
    return postData<TransactionDTO>(
      `/groups/${groupId}/contributions/${contributionId}/reverse`,
      { reason },
    );
  },
};

export const expenseApi = {
  list(
    groupId: string,
    filters: Omit<TransactionListFilters, 'type' | 'status' | 'direction' | 'memberId' | 'sort'> = {},
  ): Promise<PaginatedData<ExpenseDTO>> {
    return getPaginated<ExpenseDTO>(`/groups/${groupId}/expenses`, {
      params: filters,
    });
  },
  get(groupId: string, expenseId: string) {
    return getData<ExpenseDTO>(`/groups/${groupId}/expenses/${expenseId}`);
  },
  create(groupId: string, input: RecordExpenseInput) {
    return postData<RecordedExpenseResult>(`/groups/${groupId}/expenses`, input);
  },
  reverse(groupId: string, expenseId: string, reason: string) {
    return postData<TransactionDTO>(
      `/groups/${groupId}/expenses/${expenseId}/reverse`,
      { reason },
    );
  },
};

export const paymentRequestApi = {
  list(
    groupId: string,
    filters: PaymentRequestFilters = {},
  ): Promise<PaginatedData<PaymentRequestDTO>> {
    return getPaginated<PaymentRequestDTO>(
      `/groups/${groupId}/payment-requests`,
      { params: filters },
    );
  },
  create(groupId: string, input: CreatePaymentRequestInput) {
    return postData<CreatedPaymentRequestResult>(
      `/groups/${groupId}/payment-requests`,
      input,
    );
  },
  review(
    groupId: string,
    requestId: string,
    input: { action: 'APPROVE' | 'REJECT'; reason?: string; occurredAt?: string },
  ) {
    return postData<PaymentReviewResult>(
      `/groups/${groupId}/payment-requests/${requestId}/review`,
      input,
    );
  },
  cancel(groupId: string, requestId: string) {
    return postData<{ success: true; message?: string }>(
      `/groups/${groupId}/payment-requests/${requestId}/cancel`,
    );
  },
};

export const categoryApi = {
  list(groupId: string) {
    return getData<ExpenseCategoryDTO[]>(`/groups/${groupId}/categories`);
  },
  create(
    groupId: string,
    input: { name: string; icon?: string; color?: string },
  ) {
    return postData<ExpenseCategoryDTO>(`/groups/${groupId}/categories`, input);
  },
  update(
    groupId: string,
    categoryId: string,
    input: {
      name?: string;
      icon?: string;
      color?: string;
      isActive?: boolean;
    },
  ) {
    return patchData<ExpenseCategoryDTO>(
      `/groups/${groupId}/categories/${categoryId}`,
      input,
    );
  },
};

export const transactionApi = {
  list(
    groupId: string,
    filters: TransactionListFilters = {},
  ): Promise<PaginatedData<TransactionDTO>> {
    return getPaginated<TransactionDTO>(`/groups/${groupId}/transactions`, {
      params: filters,
    });
  },
  get(groupId: string, transactionId: string) {
    return getData<TransactionDTO>(
      `/groups/${groupId}/transactions/${transactionId}`,
    );
  },
};

export const reportApi = {
  summary(
    groupId: string,
    filters: {
      period?: 'week' | 'month' | 'last_month' | 'custom';
      from?: string;
      to?: string;
      groupBy?: 'day' | 'week' | 'month';
    } = {},
  ) {
    return getData<ReportSummaryDTO>(`/groups/${groupId}/reports/summary`, {
      params: filters,
    });
  },
};

export type { PaymentMethod };
