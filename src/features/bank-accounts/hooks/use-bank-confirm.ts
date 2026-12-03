import { useState } from "react";
import type { BankOtpChallenge } from "../types";
import { describeBankError, type BankErrorView } from "../utils/bank-errors";
import { useBankDeleteOtpChallenge, useDeleteBankAccount, useSetDefaultBankAccount } from "./use-bank-account-mutations";

export type BankConfirmKind = "delete" | "default";

type PendingDelete = { id: string; reason?: string };

/**
 * Điều phối thao tác xác nhận trên tài khoản ngân hàng:
 * - `default`: đặt mặc định trực tiếp (không đòi OTP).
 * - `delete`: C10 (QT-07, SRS v5 2.6.9 mục 13) — xin OTP `BANK_ACCOUNT_CHANGE` ở endpoint riêng của TK
 *   (`POST /{id}/delete/otp-challenge`, B5 03/12/2026) rồi gọi DELETE kèm OTP.
 */
export function useBankConfirm(onDone: () => void) {
  const remove = useDeleteBankAccount();
  const makeDefault = useSetDefaultBankAccount();
  const requestChallenge = useBankDeleteOtpChallenge();
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [challenge, setChallenge] = useState<BankOtpChallenge | null>(null);
  const [failure, setFailure] = useState<BankErrorView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = () => {
    setPendingDelete(null);
    setChallenge(null);
    setFailure(null);
    setNotice(null);
  };

  const confirm = async (kind: BankConfirmKind, id: string, reason?: string) => {
    setFailure(null);
    setNotice(null);
    try {
      if (kind === "delete") {
        setPendingDelete({ id, reason });
        setChallenge(await requestChallenge.mutateAsync(id));
        return;
      }
      await makeDefault.mutateAsync({ id, reason });
      reset();
      onDone();
    } catch (error) {
      setFailure(describeBankError(error));
    }
  };

  const confirmOtp = async (otp: string) => {
    if (!pendingDelete || !challenge) return;
    setFailure(null);
    setNotice(null);
    try {
      await remove.mutateAsync({
        id: pendingDelete.id,
        reason: pendingDelete.reason,
        otp: { otpSessionId: challenge.otpSessionId, otp },
      });
      reset();
      onDone();
    } catch (error) {
      const view = describeBankError(error);
      setFailure(view);
      // Lỗi nghiệp vụ (không phải sai/hết hạn OTP): đóng bước OTP để hiện nguyên văn câu BE trên hộp thoại xác nhận.
      if (view.kind !== "otp") setChallenge(null);
    }
  };

  const resendOtp = async () => {
    if (!pendingDelete) return;
    setFailure(null);
    setNotice(null);
    try {
      setChallenge(await requestChallenge.mutateAsync(pendingDelete.id));
      setNotice("Đã gửi mã mới");
    } catch (error) {
      setFailure(describeBankError(error));
    }
  };

  const backToConfirm = () => {
    setChallenge(null);
    setFailure(null);
    setNotice(null);
  };

  return {
    confirm,
    confirmOtp,
    resendOtp,
    backToConfirm,
    challenge,
    failure,
    notice,
    clearFailure: reset,
    isPending: remove.isPending || makeDefault.isPending || requestChallenge.isPending,
    isSubmittingOtp: remove.isPending,
    isResendingOtp: requestChallenge.isPending,
  };
}
