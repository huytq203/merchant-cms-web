import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/http/api-client";
import { sensitiveOtpChallengeSchema, type SensitiveOtp, type SensitiveOtpChallenge } from "@/lib/schemas/sensitive-otp";
import type {
  WithdrawalBatchCreateResult,
  WithdrawalCreateBody,
  WithdrawalCutoffCreateBody,
  WithdrawalCutoffOtpBody,
  WithdrawalFormData,
  WithdrawalOtpChallengeBody,
} from "../schemas/withdrawal.schema";
import type { Withdrawal } from "../types/types";
import { WITHDRAWALS_ENDPOINT } from "../withdrawal-queries";

type Attempt = { signature: string; key: string };

const signatureOf = (values: WithdrawalFormData, confirmZeroNet: boolean) =>
  JSON.stringify([
    values.subMerchantId,
    values.bankAccountId ?? "",
    values.pocket ?? "",
    values.withdrawalMode ?? "",
    values.cutoffDate ?? "",
    values.amount,
    values.reason ?? "",
    confirmZeroNet,
  ]);

/** Đầu vào tạo 1–2 lệnh tách nguồn "Rút đến ngày" trước khi gắn idempotencyKey và OTP. */
export type WithdrawalCutoffFormData = Omit<WithdrawalCutoffCreateBody, "idempotencyKey" | "otp" | "confirmZeroNet">;

const cutoffSignatureOf = (values: WithdrawalCutoffFormData, confirmZeroNet: boolean) =>
  JSON.stringify([
    values.subMerchantId,
    values.bankAccountId ?? "",
    values.cutoffDate ?? "",
    values.walletAmount ?? 0,
    values.otherAmount ?? 0,
    values.reason ?? "",
    confirmZeroNet,
  ]);

/**
 * The same request content keeps the same idempotency key, so retrying after a lost response
 * replays the BE record instead of creating a second one. Changed content gets a new key.
 */
export function useCreateWithdrawal() {
  const client = useQueryClient();
  const inFlight = useRef<Promise<Withdrawal> | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const mutation = useMutation({
    mutationFn: (body: WithdrawalCreateBody) => apiClient.post<Withdrawal>(WITHDRAWALS_ENDPOINT, body),
    onSuccess: async (withdrawal) => {
      client.setQueryData(["withdrawals", "detail", withdrawal.id], withdrawal);
      await client.invalidateQueries({ queryKey: ["withdrawals", "list"] });
      await client.invalidateQueries({ queryKey: ["withdrawals", "balance"] });
    },
  });

  const keyFor = (values: WithdrawalFormData, confirmZeroNet: boolean): string => {
    const signature = signatureOf(values, confirmZeroNet);
    if (attempt.current?.signature === signature) return attempt.current.key;
    const key = crypto.randomUUID();
    attempt.current = { signature, key };
    return key;
  };

  /** Submitting while a request is in flight returns that same request, so a double click makes one record. */
  const create = (values: WithdrawalFormData, otp: SensitiveOtp, confirmZeroNet = false): Promise<Withdrawal> => {
    if (inFlight.current) return inFlight.current;
    const body = { ...values, idempotencyKey: keyFor(values, confirmZeroNet), otp, ...(confirmZeroNet ? { confirmZeroNet } : {}) };
    const request = mutation.mutateAsync(body).finally(() => {
      inFlight.current = null;
    });
    inFlight.current = request;
    return request;
  };

  return { create, isPending: mutation.isPending, error: mutation.error, reset: mutation.reset };
}

/** Asks BE to email a code tied to one (Sub, amount) pair; a resend is the same call with the same pair. */
export function useWithdrawalOtpChallenge() {
  return useMutation({
    mutationFn: (body: WithdrawalOtpChallengeBody): Promise<SensitiveOtpChallenge> =>
      apiClient.post(`${WITHDRAWALS_ENDPOINT}/otp-challenge`, body).then((data) => sensitiveOtpChallengeSchema.parse(data)),
  });
}

/** C1: phát 1 mã OTP duy nhất cho thao tác "Rút đến ngày" tách 1–2 lệnh theo nguồn. */
export function useWithdrawalCutoffOtpChallenge() {
  return useMutation({
    mutationFn: (body: WithdrawalCutoffOtpBody): Promise<SensitiveOtpChallenge> =>
      apiClient.post(`${WITHDRAWALS_ENDPOINT}/cutoff-otp-challenge`, body).then((data) => sensitiveOtpChallengeSchema.parse(data)),
  });
}

/**
 * C1: tạo 1–2 lệnh tách nguồn trong 1 transaction atomic (`POST /by-cutoff-date`).
 * Giữ nguyên idempotency key khi gửi lại cùng nội dung; chống double-click bằng ref `inFlight`.
 */
export function useCreateWithdrawalsByCutoffDate() {
  const client = useQueryClient();
  const inFlight = useRef<Promise<WithdrawalBatchCreateResult> | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const mutation = useMutation({
    mutationFn: (body: WithdrawalCutoffCreateBody) =>
      apiClient.post<WithdrawalBatchCreateResult>(`${WITHDRAWALS_ENDPOINT}/by-cutoff-date`, body),
    onSuccess: async (batch) => {
      for (const order of batch.orders) {
        client.setQueryData(["withdrawals", "detail", order.id], order);
      }
      await client.invalidateQueries({ queryKey: ["withdrawals", "list"] });
      await client.invalidateQueries({ queryKey: ["withdrawals", "balance"] });
      await client.invalidateQueries({ queryKey: ["withdrawals", "cutoff-preview"] });
    },
  });

  const keyFor = (values: WithdrawalCutoffFormData, confirmZeroNet: boolean): string => {
    const signature = cutoffSignatureOf(values, confirmZeroNet);
    if (attempt.current?.signature === signature) return attempt.current.key;
    const key = crypto.randomUUID();
    attempt.current = { signature, key };
    return key;
  };

  const create = (
    values: WithdrawalCutoffFormData,
    otp: SensitiveOtp,
    confirmZeroNet = false,
  ): Promise<WithdrawalBatchCreateResult> => {
    if (inFlight.current) return inFlight.current;
    const body: WithdrawalCutoffCreateBody = {
      ...values,
      idempotencyKey: keyFor(values, confirmZeroNet),
      otp,
      ...(confirmZeroNet ? { confirmZeroNet } : {}),
    };
    const request = mutation.mutateAsync(body).finally(() => {
      inFlight.current = null;
    });
    inFlight.current = request;
    return request;
  };

  return { create, isPending: mutation.isPending, error: mutation.error, reset: mutation.reset };
}
