"use client";

import { Notice } from "@/components/page/Notice";
import type { WithdrawalCreateFlow } from "../hooks/use-withdrawal-create-flow";
import { WithdrawalAmountField } from "./WithdrawalAmountField";
import { WithdrawalBalancePanel } from "./WithdrawalBalancePanel";
import { WithdrawalPocketPicker } from "./WithdrawalPocketPicker";

/**
 * Hình thức "Rút theo số tiền": chọn nguồn tiền (GĐ6), nhập số tiền tùy chọn (C1) và bảng tạm tính theo thứ tự C2.
 * BE cũ không tách ngăn thì chỉ hiện bảng số dư.
 */
export function WithdrawalByAmountSection({ flow }: { flow: WithdrawalCreateFlow }) {
  const { hasPockets, pocket, pocketAvailableAmount, isAutomatic, needsPocket, blocker } = flow;
  return (
    <>
      {hasPockets ? <WithdrawalPocketPicker pockets={flow.pockets} value={pocket} onChange={flow.choosePocket} /> : null}
      {hasPockets && pocket !== null && pocketAvailableAmount > 0 && !isAutomatic ? (
        <WithdrawalAmountField
          customAmountInput={flow.customAmountInput}
          availableAmount={pocketAvailableAmount}
          error={flow.amountError}
          onChange={flow.changeAmountInput}
          onFillMax={flow.fillMaxAmount}
        />
      ) : null}
      {needsPocket ? (
        <Notice tone="info">Chọn nguồn tiền để xem số tiền rút, phí và thực nhận.</Notice>
      ) : (
        <WithdrawalBalancePanel
          balance={flow.balance}
          hasSub={Boolean(flow.values.subMerchantId)}
          blocker={blocker}
          preview={flow.amountPreview}
          usePreview={flow.isCustomAmountActive}
        />
      )}
      {/* Tự động rút: câu chặn của Sub áp cho cả hai nguồn nên vẫn hiện khi chưa chọn nguồn. */}
      {needsPocket && blocker ? <Notice tone="warning">{blocker}</Notice> : null}
    </>
  );
}
