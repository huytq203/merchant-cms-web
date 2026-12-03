import type { SensitiveOtp } from "@/lib/schemas/sensitive-otp";
import type { Withdrawal } from "../schemas/withdrawal.schema";
import { describeWithdrawalError, withdrawalFailureKind } from "../utils/withdrawal-errors";
import type { WithdrawalAmountPreview } from "./use-withdrawal-amount-preview";
import { buildCutoffOtpBody, parseSingleWithdrawalFields, shouldReturnToFormOnFailure } from "./use-withdrawal-create-helpers";
import type { WithdrawalCreateRequests } from "./use-withdrawal-create-requests";
import type { WithdrawalFormInputs } from "./use-withdrawal-form-inputs";
import type { WithdrawalReviewState } from "./use-withdrawal-review-state";
import type { WithdrawalSources } from "./use-withdrawal-sources";
import { WITHDRAWAL_REVIEW_MESSAGES } from "./withdrawal-review-guards";

type Deps = {
  inputs: WithdrawalFormInputs;
  sources: WithdrawalSources;
  amount: WithdrawalAmountPreview;
  review: WithdrawalReviewState;
  requests: WithdrawalCreateRequests;
};

/** Đọc lại số liệu bước 1 sau khi BE báo số liệu đã đổi (C1, C3, GĐ6, SRS v2). */
function useRefetchStep1({ sources, amount }: Pick<Deps, "sources" | "amount">) {
  return async (withAccount: boolean) => {
    await Promise.all([
      ...(withAccount ? [sources.receivingAccount.refetch()] : []),
      sources.overview.refetch(),
      // Đang xem số dư của một ngăn (GĐ6) thì đọc lại cả ngăn đó.
      ...(!sources.isCutoffMode && sources.balance === sources.pocketBalance ? [sources.pocketBalance.refetch()] : []),
      ...(amount.isCustomAmountActive ? [amount.amountPreview.refetch()] : []),
      ...(sources.isCutoffMode ? [amount.cutoffPreview.refetch()] : []),
    ]);
  };
}

/** Bước 3: gửi mã OTP để tạo 1 lệnh hoặc 1–2 lệnh "Rút đến ngày", và điều hướng theo loại lỗi BE trả về. */
export function useWithdrawalOtpConfirm({ inputs, sources, amount, review, requests }: Deps) {
  const refetchStep1 = useRefetchStep1({ sources, amount });
  const confirmZeroNet = () => review.zeroNetRequired && review.zeroNetAccepted;

  const routeFailure = async (error: unknown) => {
    review.setFailure(describeWithdrawalError(error));
    const kind = withdrawalFailureKind(error);
    if (kind === "zeroNet") {
      review.askZeroNetAgain();
      review.setStep("confirm");
    } else if (shouldReturnToFormOnFailure(kind) || kind === "bankAccountRequired" || kind === "accountLocked") {
      review.setStep("form");
      await refetchStep1(kind === "bankAccountRequired" || kind === "accountLocked");
    }
  };

  /** Lệnh tạo xong, hoặc câu lỗi khi bản chụp số liệu không còn/không hợp lệ (kiểm trước khi gọi BE, không tiêu mã OTP). */
  const createOrders = async (sensitiveOtp: SensitiveOtp): Promise<{ orders: Withdrawal[] } | { problem: string }> => {
    const { values } = inputs;
    if (review.cutoffStatement) {
      const reason = values.reason.trim();
      const body = { ...buildCutoffOtpBody(values.subMerchantId, sources.accountId, review.cutoffStatement), ...(reason ? { reason } : {}) };
      return { orders: (await requests.cutoffCreation.create(body, sensitiveOtp, confirmZeroNet())).orders };
    }
    if (!review.statement) return { problem: WITHDRAWAL_REVIEW_MESSAGES.reviewLost };
    const parsed = parseSingleWithdrawalFields(values, sources.accountId, review.statement);
    if (!parsed.success) return { problem: parsed.error.issues[0]?.message ?? WITHDRAWAL_REVIEW_MESSAGES.invalidRequest };
    return { orders: [await requests.creation.create(parsed.data, sensitiveOtp, confirmZeroNet())] };
  };

  return async (otp: string) => {
    if (!review.challenge) return review.setFailure(WITHDRAWAL_REVIEW_MESSAGES.otpSessionLost);
    review.setFailure(null);
    try {
      const result = await createOrders({ otpSessionId: review.challenge.otpSessionId, otp });
      if ("problem" in result) return review.setFailure(result.problem);
      review.setCreatedOrders(result.orders);
      review.setStep("sent");
    } catch (error) {
      await routeFailure(error);
    }
  };
}
