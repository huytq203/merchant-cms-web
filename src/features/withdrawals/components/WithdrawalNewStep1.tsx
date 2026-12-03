"use client";

import { Notice } from "@/components/page/Notice";
import { Button } from "@/components/ui/button/Button";
import { Select } from "@/components/ui/select/Select";
import { Textarea } from "@/components/ui/textarea/Textarea";
import type { WithdrawalCreateFlow } from "../hooks/use-withdrawal-create-flow";
import { WithdrawalByAmountSection } from "./WithdrawalByAmountSection";
import { WithdrawalCutoffPreviewPanel } from "./WithdrawalCutoffPreviewPanel";
import { WithdrawalModeTabs } from "./WithdrawalModeTabs";
import { WithdrawalReceivingAccount } from "./WithdrawalReceivingAccount";

type Props = { flow: WithdrawalCreateFlow; onCancel: () => void };

/** Bật nút "Tiếp tục" khi số liệu đang hiển thị đủ để chụp sang bước 2 (không đang tính lại, không bị chặn). */
function canContinueStep1(flow: WithdrawalCreateFlow): boolean {
  if (!flow.account || flow.isAutomatic) return false;
  if (flow.isCutoffMode) {
    return (flow.cutoffPreview.data?.orders.length ?? 0) > 0 && !flow.cutoffPreview.isFetching;
  }
  if (flow.blocker || flow.needsPocket || flow.amountError) return false;
  if (!flow.isCustomAmountActive) return Boolean(flow.balance.data);
  const { amountPreview } = flow;
  // Đang chờ debounce: bảng chưa tính cho đúng số vừa gõ.
  return !flow.isAmountSettling && Boolean(amountPreview.data) && !amountPreview.isError && !amountPreview.isFetching;
}

/**
 * Bước 1: chọn Sub-merchant, xem tài khoản nhận đang gán, chọn hình thức rút ("Rút theo số tiền" 1 nguồn
 * hoặc "Rút đến ngày" tách 1–2 nguồn bằng 1 OTP) và kiểm tra bảng tạm tính theo thứ tự C2.
 */
export function WithdrawalNewStep1({ flow, onCancel }: Props) {
  const { values, errors, change, subChoices } = flow;
  const subSelectOptions = subChoices.map((choice) => ({ value: choice.id, label: choice.label }));

  return (
    <form onSubmit={flow.review} className="mt-2 space-y-4">
      <Select
        label="Sub-merchant"
        value={values.subMerchantId}
        onChange={(value) => change("subMerchantId", value)}
        options={subSelectOptions}
        placeholder="Chọn Sub-merchant"
        emptyText="Chưa có Sub-merchant để rút tiền"
        clearable={false}
        error={errors.subMerchantId}
        description="Cổng merchant chỉ rút tiền theo Sub-merchant."
      />
      <WithdrawalReceivingAccount receivingAccount={flow.receivingAccount} account={flow.account} hasSub={Boolean(values.subMerchantId)} />
      {flow.hasPockets && !flow.isAutomatic ? <WithdrawalModeTabs mode={flow.mode} onChange={flow.changeMode} /> : null}
      {flow.isCutoffMode ? (
        <WithdrawalCutoffPreviewPanel cutoffDate={flow.cutoffDate} onCutoffDateChange={flow.changeCutoffDate} preview={flow.cutoffPreview} />
      ) : (
        <WithdrawalByAmountSection flow={flow} />
      )}
      <Textarea
        label="Ghi chú"
        placeholder="Ví dụ: Rút tiền cuối tháng"
        maxLength={500}
        value={values.reason}
        onChange={(event) => change("reason", event.target.value)}
        error={errors.reason}
      />
      {flow.otpFailure ? <Notice tone="danger">{flow.otpFailure}</Notice> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" variant="solid" disabled={!canContinueStep1(flow)}>
          Tiếp tục
        </Button>
      </div>
    </form>
  );
}
