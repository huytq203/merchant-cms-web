import "server-only";

import { pageSchema } from "@/lib/be/envelope";
import { merchantClient } from "@/lib/be/services";
import { ok } from "@/lib/http/result";
import type { BeResult } from "@/lib/be/client";
import { sensitiveOtpChallengeSchema } from "@/lib/schemas/sensitive-otp";
import { WITHDRAWAL_STATUS_GROUPS } from "@/features/withdrawals/constants/Withdrawal.constants";
import {
  withdrawalBalanceSchema,
  withdrawalBatchCreateResponseSchema,
  withdrawalCutoffPreviewSchema,
  withdrawalPreviewSchema,
  withdrawalResponseSchema,
  type Withdrawal,
  type WithdrawalBalance,
  type WithdrawalBatchCreateResult,
  type WithdrawalCreateBody,
  type WithdrawalCutoffCreateBody,
  type WithdrawalCutoffOtpBody,
  type WithdrawalCutoffPreview,
  type WithdrawalOtpChallengeBody,
  type WithdrawalPreview,
} from "@/features/withdrawals/schemas/withdrawal.schema";
import type {
  WithdrawalCutoffPreviewQuery,
  WithdrawalListFilter,
  WithdrawalListResult,
  WithdrawalPocket,
  WithdrawalPreviewQuery,
} from "@/features/withdrawals/types/types";
import { toWithdrawalCreateRequest, toWithdrawalCutoffCreateRequest } from "@/features/withdrawals/utils/withdrawal-mapper";
import { formatSubMerchantIds } from "@/features/sub-merchants/utils/sub-merchant-ids";
import { withdrawalPaths } from "./withdrawal.paths";

/** The stage a merchant picks stands for several BE statuses, sent as one comma separated list. */
const statusesOf = (filter: WithdrawalListFilter): string | undefined =>
  WITHDRAWAL_STATUS_GROUPS.find((group) => group.value === filter.statusGroup)?.statuses.join(",");

// BE scopes the list by the session, so rows and total are used as returned.
export async function listWithdrawals(filter: WithdrawalListFilter): Promise<BeResult<WithdrawalListResult>> {
  const result = await merchantClient().get({
    path: withdrawalPaths.list,
    schema: pageSchema(withdrawalResponseSchema),
    query: {
      page: filter.page,
      size: filter.pageSize,
      transactionCode: filter.transactionCode,
      status: statusesOf(filter),
      subMerchantIds: formatSubMerchantIds(filter.subMerchantIds),
      createdFrom: filter.createdFrom,
      createdTo: filter.createdTo,
      pocket: filter.pocket,
    },
  });
  return result.success ? ok({ rows: result.data.content, total: result.data.totalElements }) : result;
}

export const getWithdrawal = (id: string): Promise<BeResult<Withdrawal>> =>
  merchantClient().get({ path: withdrawalPaths.detail(id), schema: withdrawalResponseSchema });

export const createWithdrawal = (body: WithdrawalCreateBody): Promise<BeResult<Withdrawal>> =>
  merchantClient().post({
    path: withdrawalPaths.create,
    schema: withdrawalResponseSchema,
    body: toWithdrawalCreateRequest(body),
  });

/** BE derives the Master from the Sub and answers 404 for a Sub outside the caller's scope. */
/**
 * `bankAccountId`: the receiving account chosen in the form; BE prices the fee for it (and checks it belongs to the Sub).
 * `pocket` (GĐ6): ask for one pocket's figures; without it BE answers the old Sub-wide figures plus both pockets.
 */
export const getWithdrawalBalance = (
  subMerchantId: string,
  bankAccountId?: string,
  pocket?: WithdrawalPocket,
): Promise<BeResult<WithdrawalBalance>> =>
  merchantClient().get({
    path: withdrawalPaths.balance,
    schema: withdrawalBalanceSchema,
    query: { subMerchantId, ...(bankAccountId ? { bankAccountId } : {}), ...(pocket ? { pocket } : {}) },
  });

/** The operation is fixed here; the code is tied to this (account, amount) pair, so the caller names both. */
export const requestWithdrawalOtp = (body: WithdrawalOtpChallengeBody) =>
  merchantClient().post({ path: withdrawalPaths.otpChallenge, schema: sensitiveOtpChallengeSchema, body });

/**
 * C1 + C2: xem trước 1 lệnh rút theo chế độ `BY_AMOUNT` (rút theo số tiền từ 1 nguồn) hoặc `BY_CUTOFF_DATE`.
 * BE định giá phí F trên toàn bộ số tiền rút G trước, rồi cấn trừ ký quỹ Q = min(H, G − F).
 */
export const getWithdrawalPreview = (query: WithdrawalPreviewQuery): Promise<BeResult<WithdrawalPreview>> =>
  merchantClient().get({
    path: withdrawalPaths.preview,
    schema: withdrawalPreviewSchema,
    query: {
      subMerchantId: query.subMerchantId,
      ...(query.withdrawalMode ? { withdrawalMode: query.withdrawalMode } : {}),
      ...(query.cutoffDate ? { cutoffDate: query.cutoffDate } : {}),
      ...(query.amount !== undefined ? { amount: query.amount } : {}),
      ...(query.pocket ? { pocket: query.pocket } : {}),
      ...(query.bankAccountId ? { bankAccountId: query.bankAccountId } : {}),
    },
  });

/**
 * C1 (FR-MER-WITHDRAW-01/02): xem trước "Rút đến ngày" tách sẵn 0, 1 hoặc 2 lệnh theo nguồn
 * (`WALLET` trước, `OTHER` sau, cấn trừ ký quỹ nối tiếp) kèm danh sách `skippedPockets`.
 */
export const getWithdrawalCutoffPreview = (
  query: WithdrawalCutoffPreviewQuery,
): Promise<BeResult<WithdrawalCutoffPreview>> =>
  merchantClient().get({
    path: withdrawalPaths.cutoffPreview,
    schema: withdrawalCutoffPreviewSchema,
    query: {
      subMerchantId: query.subMerchantId,
      ...(query.cutoffDate ? { cutoffDate: query.cutoffDate } : {}),
      ...(query.bankAccountId ? { bankAccountId: query.bankAccountId } : {}),
    },
  });

/** C1 (FR-MER-WITHDRAW-02/04): phát 1 mã OTP duy nhất cho thao tác "Rút đến ngày" tách 1–2 lệnh theo nguồn. */
export const requestWithdrawalCutoffOtp = (body: WithdrawalCutoffOtpBody) =>
  merchantClient().post({
    path: withdrawalPaths.cutoffOtpChallenge,
    schema: sensitiveOtpChallengeSchema,
    body,
  });

/** C1 (FR-MER-WITHDRAW-01/02/04): tạo 1–2 lệnh tách nguồn trong 1 transaction atomic bằng 1 mã OTP. */
export const createWithdrawalsByCutoffDate = (
  body: WithdrawalCutoffCreateBody,
): Promise<BeResult<WithdrawalBatchCreateResult>> =>
  merchantClient().post({
    path: withdrawalPaths.createByCutoffDate,
    schema: withdrawalBatchCreateResponseSchema,
    body: toWithdrawalCutoffCreateRequest(body),
  });
