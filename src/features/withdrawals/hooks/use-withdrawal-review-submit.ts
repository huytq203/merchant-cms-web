import type { FormEvent } from "react";
import type { WithdrawalAmountPreview } from "./use-withdrawal-amount-preview";
import { parseSingleWithdrawalFields } from "./use-withdrawal-create-helpers";
import type { WithdrawalFormInputs } from "./use-withdrawal-form-inputs";
import type { WithdrawalReviewState } from "./use-withdrawal-review-state";
import type { WithdrawalSources } from "./use-withdrawal-sources";
import { resolveCutoffReview, resolveSingleReview, WITHDRAWAL_REVIEW_MESSAGES } from "./withdrawal-review-guards";

type Deps = {
  inputs: WithdrawalFormInputs;
  sources: WithdrawalSources;
  amount: WithdrawalAmountPreview;
  review: WithdrawalReviewState;
};

/**
 * Nút "Tiếp tục" ở bước 1: chụp số liệu đang hiển thị rồi sang bước 2. Thiếu điều kiện nào thì hiện câu lỗi tiếng Việt
 * tương ứng (không `return` im lặng).
 */
export function useWithdrawalReviewSubmit({ inputs, sources, amount, review }: Deps) {
  const reviewCutoff = () => {
    const outcome = resolveCutoffReview({
      hasAccount: Boolean(sources.account),
      isAutomatic: sources.isAutomatic,
      preview: amount.cutoffPreview.data,
    });
    if (!outcome.ok) return review.setFailure(outcome.message);
    review.enterConfirmStep(null, outcome.value);
  };

  const reviewSingle = () => {
    const outcome = resolveSingleReview({
      needsPocket: amount.needsPocket,
      hasAccount: Boolean(sources.account),
      blocker: amount.blocker,
      amountError: amount.amountError,
      isCustomAmountActive: amount.isCustomAmountActive,
      isAmountSettling: amount.isAmountSettling,
      preview: amount.amountPreview.data,
      balance: sources.balance.data,
      pocket: inputs.pocket,
      hasPockets: sources.hasPockets,
    });
    if (!outcome.ok) return review.setFailure(outcome.message);
    const parsed = parseSingleWithdrawalFields(inputs.values, sources.accountId, outcome.value);
    if (!parsed.success) {
      return review.setFailure(parsed.error.issues[0]?.message ?? WITHDRAWAL_REVIEW_MESSAGES.invalidRequest);
    }
    inputs.setErrors({});
    review.enterConfirmStep(outcome.value, null);
  };

  return (event: FormEvent) => {
    event.preventDefault();
    if (!inputs.values.subMerchantId) return inputs.setErrors({ subMerchantId: "Chọn Sub-merchant" });
    if (sources.isCutoffMode) return reviewCutoff();
    reviewSingle();
  };
}
