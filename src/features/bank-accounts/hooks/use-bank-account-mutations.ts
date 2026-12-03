import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/http/api-client";
import { BANK_ACCOUNTS_ENDPOINT } from "../bank-account-queries";
import type { BankOtp, BankOtpChallenge, BankUpdateResponse, CreateBankRequest, UpdateBankRequest } from "../types";

type ReasonInput = { id: string; reason?: string };
type DeleteInput = { id: string; reason?: string; otp: BankOtp };

/**
 * Gán/chuyển Sub đổi TK nhận tiền của Sub (SRS v2), nên làm mới cả danh sách Sub (badge "Tài khoản rút tiền bị khóa",
 * TK đang dùng) và TK nhận tiền ở màn rút, không chỉ danh sách TK.
 */
async function refreshAccounts(client: QueryClient, id?: string): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ["bank-accounts", "list"] }),
    client.invalidateQueries({ queryKey: ["sub-merchants"] }),
    client.invalidateQueries({ queryKey: ["withdrawals", "receiving-account"] }),
    client.invalidateQueries({ queryKey: ["withdrawals", "balance"] }),
  ]);
  if (id) await client.invalidateQueries({ queryKey: ["bank-accounts", "detail", id] });
}

export function useBankOtpChallenge() {
  return useMutation({
    mutationFn: (targetId?: string) =>
      apiClient.post<BankOtpChallenge>(`${BANK_ACCOUNTS_ENDPOINT}/otp-challenge`, targetId ? { targetId } : {}),
  });
}

/** B5 (QT-07): xin OTP xoá đúng một TK; mã chung `/otp-challenge` không dùng được cho thao tác xoá. */
export function useBankDeleteOtpChallenge() {
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post<BankOtpChallenge>(`${BANK_ACCOUNTS_ENDPOINT}/${encodeURIComponent(id)}/delete/otp-challenge`, {}),
  });
}

export function useCreateBankAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateBankRequest) => apiClient.post<BankUpdateResponse>(BANK_ACCOUNTS_ENDPOINT, request),
    onSuccess: async () => {
      await refreshAccounts(client);
      toast.success("Đã thêm tài khoản, tài khoản đang ở trạng thái Chờ xác minh");
    },
  });
}

export function useUpdateBankAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, request }: { id: string; request: UpdateBankRequest }) =>
      apiClient.put<BankUpdateResponse>(`${BANK_ACCOUNTS_ENDPOINT}/${id}`, request),
    // SRS v2: PUT luôn `applied: true` (không còn đề xuất chờ duyệt) nên chỉ có một câu báo thành công.
    onSuccess: async (_result, { id }) => {
      await refreshAccounts(client, id);
      toast.success("Cập nhật tài khoản thành công");
    },
  });
}

export function useSetDefaultBankAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: ReasonInput) =>
      apiClient.put<BankUpdateResponse>(`${BANK_ACCOUNTS_ENDPOINT}/${id}/default`, reason ? { reason } : {}),
    onSuccess: async (_result, { id }) => {
      await refreshAccounts(client, id);
      toast.success("Đã đặt làm tài khoản mặc định");
    },
  });
}

export function useDeleteBankAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason, otp }: DeleteInput) =>
      apiClient.delete<undefined>(`${BANK_ACCOUNTS_ENDPOINT}/${id}`, {
        body: reason ? { reason, otp } : { otp },
      }),
    onSuccess: async (_result, { id }) => {
      await refreshAccounts(client);
      client.removeQueries({ queryKey: ["bank-accounts", "detail", id] });
      toast.success("Đã xoá tài khoản ngân hàng");
    },
  });
}
