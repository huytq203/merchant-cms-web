import type { WithdrawalMode, WithdrawalPocket } from "../schemas/withdrawal.schema";
import type { WithdrawalFormFields } from "./use-withdrawal-create-helpers";
import type { WithdrawalCreateRequests } from "./use-withdrawal-create-requests";
import type { WithdrawalFormInputs } from "./use-withdrawal-form-inputs";
import type { WithdrawalReviewState } from "./use-withdrawal-review-state";

type Deps = {
  inputs: WithdrawalFormInputs;
  review: WithdrawalReviewState;
  requests: WithdrawalCreateRequests;
  pocketAvailableAmount: number;
};

/**
 * Thao tác đổi lựa chọn ở bước 1. Mọi thay đổi ảnh hưởng số liệu đều bỏ bản chụp, OTP và lỗi cũ, để mã OTP và lệnh tạo
 * luôn gắn đúng bộ số liệu người dùng đang thấy.
 */
export function useWithdrawalFormActions({ inputs, review, requests, pocketAvailableAmount }: Deps) {
  const resetReviewAndOtp = () => {
    review.clearReview();
    requests.resetCreation();
  };

  const selectPocket = (next: WithdrawalPocket | null) => {
    inputs.setPocket(next);
    inputs.setCustomAmountInput(null);
    resetReviewAndOtp();
  };

  const changeMode = (next: WithdrawalMode) => {
    if (next === inputs.mode) return;
    inputs.setMode(next);
    inputs.setCustomAmountInput(null);
    resetReviewAndOtp();
  };

  const changeCutoffDate = (next: string) => {
    if (next === inputs.cutoffDate) return;
    inputs.setCutoffDate(next);
    resetReviewAndOtp();
  };

  const choosePocket = (next: WithdrawalPocket) => {
    if (next !== inputs.pocket) selectPocket(next);
  };

  const changeAmountInput = (next: string | null) => {
    inputs.setCustomAmountInput(next);
    resetReviewAndOtp();
  };

  /** "Rút tối đa": quay về rút toàn bộ khả dụng của ngăn (null); ngăn trống thì không làm gì. */
  const fillMaxAmount = () => {
    if (pocketAvailableAmount > 0) changeAmountInput(null);
  };

  const change = <K extends keyof WithdrawalFormFields>(field: K, value: WithdrawalFormFields[K]) => {
    // Đổi Sub thì nguồn tiền và số tiền của Sub cũ không còn ý nghĩa.
    if (field === "subMerchantId") selectPocket(null);
    inputs.setValues((current) => ({ ...current, [field]: value }));
    inputs.setErrors((current) => ({ ...current, [field]: undefined }));
    review.setFailure(null);
    requests.resetCreation();
  };

  return { change, changeMode, changeCutoffDate, choosePocket, changeAmountInput, fillMaxAmount };
}
