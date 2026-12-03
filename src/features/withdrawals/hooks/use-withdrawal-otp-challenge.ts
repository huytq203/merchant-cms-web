import type { SensitiveOtpChallenge } from "@/lib/schemas/sensitive-otp";
import { describeWithdrawalError } from "../utils/withdrawal-errors";
import { buildCutoffOtpBody } from "./use-withdrawal-create-helpers";
import type { WithdrawalCreateRequests } from "./use-withdrawal-create-requests";
import type { WithdrawalFormInputs } from "./use-withdrawal-form-inputs";
import type { WithdrawalReviewState } from "./use-withdrawal-review-state";
import { WITHDRAWAL_REVIEW_MESSAGES } from "./withdrawal-review-guards";

type Deps = {
  inputs: WithdrawalFormInputs;
  accountId: string | undefined;
  review: WithdrawalReviewState;
  requests: WithdrawalCreateRequests;
};

/** Bước 2 → 3: phát mã OTP gắn đúng bản chụp số liệu (1 lệnh hoặc "Rút đến ngày"), gửi lại mã và quay lại bước trước. */
export function useWithdrawalOtpChallenge({ inputs, accountId, review, requests }: Deps) {
  const { statement, cutoffStatement } = review;

  /** null = không còn bản chụp số liệu để gắn mã (ví dụ đã bị xoá khi đổi lựa chọn). */
  const requestChallenge = (): Promise<SensitiveOtpChallenge> | null => {
    const subMerchantId = inputs.values.subMerchantId;
    if (cutoffStatement) {
      return requests.requestCutoffOtp.mutateAsync(buildCutoffOtpBody(subMerchantId, accountId, cutoffStatement));
    }
    if (!statement) return null;
    return requests.requestOtp.mutateAsync({
      subMerchantId,
      ...(accountId ? { bankAccountId: accountId } : {}),
      ...(statement.pocket ? { pocket: statement.pocket } : {}),
      amount: statement.readyAmount,
    });
  };

  /** Phát mã; `onIssued` nhận phiên OTP mới. Mất bản chụp hoặc BE từ chối thì hiện câu lỗi, không im lặng. */
  const issue = async (onIssued: (challenge: SensitiveOtpChallenge) => void) => {
    review.setFailure(null);
    const pending = requestChallenge();
    if (!pending) return review.setFailure(WITHDRAWAL_REVIEW_MESSAGES.reviewLost);
    try {
      onIssued(await pending);
    } catch (error) {
      review.setFailure(describeWithdrawalError(error));
    }
  };

  const sendCode = async () => {
    if (review.zeroNetRequired && !review.zeroNetAccepted) {
      return review.setFailure(WITHDRAWAL_REVIEW_MESSAGES.zeroNetUnconfirmed);
    }
    await issue((challenge) => {
      review.setChallenge(challenge);
      review.setStep("otp");
    });
  };

  const back = () => {
    requests.resetCreation();
    review.setFailure(null);
    review.setStep(review.step === "otp" ? "confirm" : "form");
  };

  return { sendCode, resend: () => issue(review.setChallenge), back };
}
