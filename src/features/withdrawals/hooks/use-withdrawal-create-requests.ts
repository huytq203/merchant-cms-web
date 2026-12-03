import {
  useCreateWithdrawal,
  useCreateWithdrawalsByCutoffDate,
  useWithdrawalCutoffOtpChallenge,
  useWithdrawalOtpChallenge,
} from "./use-withdrawal-mutations";

/** Gom 4 lời gọi ghi của luồng tạo lệnh rút: phát OTP (1 lệnh / rút đến ngày) và tạo lệnh (1 lệnh / 1–2 lệnh). */
export function useWithdrawalCreateRequests() {
  const requestOtp = useWithdrawalOtpChallenge();
  const requestCutoffOtp = useWithdrawalCutoffOtpChallenge();
  const creation = useCreateWithdrawal();
  const cutoffCreation = useCreateWithdrawalsByCutoffDate();

  /** Xoá lỗi của lần tạo trước để không hiện lỗi cũ trên số liệu mới. */
  const resetCreation = () => {
    creation.reset();
    cutoffCreation.reset();
  };

  return {
    requestOtp,
    requestCutoffOtp,
    creation,
    cutoffCreation,
    resetCreation,
    isSending: creation.isPending || cutoffCreation.isPending,
    isRequestingCode: requestOtp.isPending || requestCutoffOtp.isPending,
  };
}

export type WithdrawalCreateRequests = ReturnType<typeof useWithdrawalCreateRequests>;
