import { readFieldErrors } from "../utils/withdrawal-errors";
import type {
  WithdrawalCreateStep,
  WithdrawalFormErrors,
  WithdrawalFormFields,
  WithdrawalStatement,
  WithdrawalSubChoice,
} from "./use-withdrawal-create-helpers";
import { useWithdrawalAmountPreview } from "./use-withdrawal-amount-preview";
import { useWithdrawalCreateRequests } from "./use-withdrawal-create-requests";
import { useWithdrawalFormActions } from "./use-withdrawal-form-actions";
import { useWithdrawalFormInputs } from "./use-withdrawal-form-inputs";
import { useWithdrawalOtpChallenge } from "./use-withdrawal-otp-challenge";
import { useWithdrawalOtpConfirm } from "./use-withdrawal-otp-confirm";
import { useWithdrawalReviewState } from "./use-withdrawal-review-state";
import { useWithdrawalReviewSubmit } from "./use-withdrawal-review-submit";
import { useWithdrawalSources } from "./use-withdrawal-sources";

export type {
  WithdrawalCreateStep,
  WithdrawalFormErrors,
  WithdrawalFormFields,
  WithdrawalStatement,
  WithdrawalSubChoice,
};

/**
 * Luồng 4 bước tạo lệnh rút tiền trên Merchant Portal:
 * Bước 1 (form): chọn Sub → chọn hình thức ("Rút theo số tiền" 1 nguồn hoặc "Rút đến ngày" tách 1–2 nguồn).
 * Bước 2 (confirm): xem lại thứ tự C2 (G → F → Q → B) và tick xác nhận riêng nếu thực nhận = 0.
 * Bước 3 (otp): xác thực 1 mã OTP (tạo 1 lệnh hoặc tạo atomic 1–2 lệnh).
 * Bước 4 (sent): hiển thị 1 hoặc 2 lệnh đã gửi.
 * Hook này chỉ ghép các hook con; mỗi hook con giữ một phần trách nhiệm (giới hạn kích thước theo rule Portal).
 */
export function useWithdrawalCreateFlow(subChoices: readonly WithdrawalSubChoice[] = []) {
  const inputs = useWithdrawalFormInputs(subChoices);
  const { values, mode, cutoffDate, pocket, customAmountInput } = inputs;
  const sources = useWithdrawalSources({ subMerchantId: values.subMerchantId, mode, pocket });
  const amount = useWithdrawalAmountPreview({ subMerchantId: values.subMerchantId, pocket, customAmountInput, cutoffDate }, sources);
  const review = useWithdrawalReviewState();
  const requests = useWithdrawalCreateRequests();
  const actions = useWithdrawalFormActions({ inputs, review, requests, pocketAvailableAmount: sources.pocketAvailableAmount });
  const otp = useWithdrawalOtpChallenge({ inputs, accountId: sources.accountId, review, requests });
  const submitReview = useWithdrawalReviewSubmit({ inputs, sources, amount, review });
  const confirm = useWithdrawalOtpConfirm({ inputs, sources, amount, review, requests });
  const { creation, cutoffCreation } = requests;

  return {
    ...sources,
    ...amount,
    ...actions,
    ...otp,
    values, mode, cutoffDate, pocket, customAmountInput, subChoices,
    errors: { ...readFieldErrors(creation.error ?? cutoffCreation.error), ...inputs.errors },
    step: review.step,
    statement: review.statement,
    cutoffStatement: review.cutoffStatement,
    challenge: review.challenge,
    createdOrders: review.createdOrders,
    created: review.createdOrders[0] ?? null,
    // Tên cũ giữ cho các bước UI: câu lỗi chung của luồng (OTP, BE từ chối, thiếu dữ liệu khi bấm Tiếp tục/Xác nhận).
    otpFailure: review.failure,
    zeroNetRequired: review.zeroNetRequired,
    zeroNetAccepted: review.zeroNetAccepted,
    acceptZeroNet: review.acceptZeroNet,
    isSending: requests.isSending,
    isRequestingCode: requests.isRequestingCode,
    review: submitReview,
    confirm,
  };
}

export type WithdrawalCreateFlow = ReturnType<typeof useWithdrawalCreateFlow>;
