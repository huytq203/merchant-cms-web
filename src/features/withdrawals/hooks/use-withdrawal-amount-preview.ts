import { useQuery } from "@tanstack/react-query";
import useDebounce from "@/hooks/useDebounce";
import type { WithdrawalPocket } from "../schemas/withdrawal.schema";
import {
  AUTOMATIC_SETTLEMENT_BLOCKER,
  customAmountError,
  parseCustomWithdrawalAmount,
  withdrawalBlocker,
} from "../utils/withdrawal-limits";
import { withdrawalQueries } from "../withdrawal-queries";
import type { WithdrawalSources } from "./use-withdrawal-sources";

/** Chờ người dùng ngừng gõ trước khi hỏi `/preview`, để không gọi API ở mỗi phím. */
export const PREVIEW_DEBOUNCE_MS = 300;

type AmountInputs = {
  subMerchantId: string;
  pocket: WithdrawalPocket | null;
  customAmountInput: string | null;
  cutoffDate: string;
};

/**
 * Số tiền tùy chọn (C1) và các bảng xem trước: `/preview` cho "Rút theo số tiền", `/cutoff-preview` cho "Rút đến ngày".
 * `/preview` chỉ gọi khi số tiền đã đứng yên {@link PREVIEW_DEBOUNCE_MS}; queryKey vẫn mang số đang gõ để bảng không hiện
 * số liệu của số tiền cũ trong lúc chờ.
 */
export function useWithdrawalAmountPreview(inputs: AmountInputs, sources: WithdrawalSources) {
  const { subMerchantId, pocket, customAmountInput, cutoffDate } = inputs;
  const { isCutoffMode, hasPockets, pocketAvailableAmount, balance, accountId, isAutomatic, receivingAccount } = sources;
  const pocketChosen = !isCutoffMode && hasPockets && pocket !== null;
  const amountError = pocketChosen && customAmountInput !== null ? customAmountError(customAmountInput, pocketAvailableAmount) : null;
  const parsedCustomAmount = customAmountInput !== null ? parseCustomWithdrawalAmount(customAmountInput) : null;
  const isCustomAmountActive =
    pocketChosen && parsedCustomAmount !== null && amountError === null && parsedCustomAmount !== balance.data?.readyAmount;
  const settledAmount = useDebounce(parsedCustomAmount, PREVIEW_DEBOUNCE_MS);
  const isAmountSettling = isCustomAmountActive && settledAmount !== parsedCustomAmount;

  const amountPreview = useQuery(withdrawalQueries.preview(
    { subMerchantId, withdrawalMode: "BY_AMOUNT", amount: parsedCustomAmount ?? undefined, pocket: pocket ?? undefined, bankAccountId: accountId },
    isCustomAmountActive && !isAmountSettling && !isAutomatic,
  ));
  const cutoffPreview = useQuery(withdrawalQueries.cutoffPreview(
    { subMerchantId, cutoffDate, bankAccountId: accountId },
    subMerchantId !== "" && !receivingAccount.isPending && isCutoffMode && !isAutomatic,
  ));

  const needsPocket = hasPockets && !isCutoffMode && pocket === null;
  const blocker = isAutomatic ? AUTOMATIC_SETTLEMENT_BLOCKER : isCutoffMode || needsPocket ? null : withdrawalBlocker(balance.data);

  return { amountError, isCustomAmountActive, isAmountSettling, amountPreview, cutoffPreview, needsPocket, blocker };
}

export type WithdrawalAmountPreview = ReturnType<typeof useWithdrawalAmountPreview>;
