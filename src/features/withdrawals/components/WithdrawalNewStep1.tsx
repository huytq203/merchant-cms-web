"use client";

import { Notice } from "@/components/page/Notice";
import { StatusBadge } from "@/components/page/StatusBadge";
import { Button } from "@/components/ui/button/Button";
import { Select } from "@/components/ui/select/Select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs/Tabs";
import { Textarea } from "@/components/ui/textarea/Textarea";
import { bankAccountStatusLabel, bankAccountStatusTone, bankDisplayName } from "@/features/bank-accounts/utils/bank-mapper";
import { WITHDRAWAL_MODE_LABELS } from "../constants/Withdrawal.constants";
import type { WithdrawalCreateFlow } from "../hooks/use-withdrawal-create-flow";
import { withdrawalModeSchema } from "../schemas/withdrawal.schema";
import { WithdrawalAmountField } from "./WithdrawalAmountField";
import { WithdrawalBalancePanel } from "./WithdrawalBalancePanel";
import { WithdrawalCutoffPreviewPanel } from "./WithdrawalCutoffPreviewPanel";
import { WithdrawalPocketPicker } from "./WithdrawalPocketPicker";

type Props = { flow: WithdrawalCreateFlow; onCancel: () => void };

/**
 * Bước 1: chọn Sub-merchant, xem tài khoản nhận đang gán, chọn hình thức rút ("Rút theo số tiền" 1 nguồn
 * hoặc "Rút đến ngày" tách 1–2 nguồn bằng 1 OTP) và kiểm tra bảng tạm tính theo thứ tự C2.
 */
export function WithdrawalNewStep1({ flow, onCancel }: Props) {
  const {
    values, errors, change, receivingAccount, account, overview, balance, amountPreview, cutoffPreview,
    blocker, subChoices, hasPockets, needsPocket, pockets, pocket, mode, isCutoffMode,
    cutoffDate, customAmountInput, pocketAvailableAmount, amountError, isCustomAmountActive,
  } = flow;
  const subSelectOptions = subChoices.map((choice) => ({ value: choice.id, label: choice.label }));
  const accountLoadError = receivingAccount.isError ? receivingAccount.error.message : undefined;
  const showModeTabs = hasPockets && !overview.data?.automaticSettlement;

  const canContinue = isCutoffMode
    ? Boolean(account) &&
      (cutoffPreview.data?.orders.length ?? 0) > 0 &&
      !cutoffPreview.isFetching &&
      !overview.data?.automaticSettlement
    : Boolean(account) &&
      !blocker &&
      !needsPocket &&
      !amountError &&
      (isCustomAmountActive
        ? Boolean(amountPreview.data) && !amountPreview.isError && !amountPreview.isFetching
        : Boolean(balance.data));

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
      {values.subMerchantId && receivingAccount.isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải tài khoản nhận...</p>
      ) : null}
      {accountLoadError ? <Notice tone="danger">{accountLoadError}</Notice> : null}
      {receivingAccount.isSuccess ? (
        <dl aria-label="Tài khoản nhận" className="rounded-xl border border-border bg-card p-4 text-sm">
          <dt className="text-muted-foreground">Tài khoản nhận</dt>
          {account ? (
            <>
              <dd className="flex flex-wrap items-center gap-2 font-medium">
                {bankDisplayName(account.bankCode)} {account.accountNumberMasked}
                <StatusBadge label={bankAccountStatusLabel(account.accountStatus)} tone={bankAccountStatusTone(account.accountStatus)} />
              </dd>
              <dd className="text-muted-foreground">{account.accountName}</dd>
            </>
          ) : (
            <dd className="font-medium">Sub-merchant chưa được gán tài khoản ngân hàng</dd>
          )}
        </dl>
      ) : null}
      {showModeTabs ? (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Hình thức rút tiền</p>
          <Tabs
            value={mode}
            onValueChange={(next) => {
              const parsed = withdrawalModeSchema.safeParse(next);
              if (parsed.success) flow.changeMode(parsed.data);
            }}
          >
            <TabsList aria-label="Hình thức rút tiền">
              <TabsTrigger value="BY_AMOUNT">{WITHDRAWAL_MODE_LABELS.BY_AMOUNT}</TabsTrigger>
              <TabsTrigger value="BY_CUTOFF_DATE">{WITHDRAWAL_MODE_LABELS.BY_CUTOFF_DATE}</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      ) : null}
      {isCutoffMode ? (
        <WithdrawalCutoffPreviewPanel
          cutoffDate={cutoffDate}
          onCutoffDateChange={flow.changeCutoffDate}
          preview={cutoffPreview}
        />
      ) : (
        <>
          {hasPockets ? <WithdrawalPocketPicker pockets={pockets} value={pocket} onChange={flow.choosePocket} /> : null}
          {hasPockets && pocket !== null && pocketAvailableAmount > 0 && !overview.data?.automaticSettlement ? (
            <WithdrawalAmountField
              customAmountInput={customAmountInput}
              availableAmount={pocketAvailableAmount}
              error={amountError}
              onChange={flow.changeAmountInput}
              onFillMax={flow.fillMaxAmount}
            />
          ) : null}
          {needsPocket ? (
            <Notice tone="info">Chọn nguồn tiền để xem số tiền rút, phí và thực nhận.</Notice>
          ) : (
            <WithdrawalBalancePanel
              balance={balance}
              hasSub={Boolean(values.subMerchantId)}
              blocker={blocker}
              preview={amountPreview}
              usePreview={isCustomAmountActive}
            />
          )}
          {/* Tự động rút: câu chặn của Sub áp cho cả hai nguồn nên vẫn hiện khi chưa chọn nguồn. */}
          {needsPocket && blocker ? <Notice tone="warning">{blocker}</Notice> : null}
        </>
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
        <Button type="submit" variant="solid" disabled={!canContinue}>
          Tiếp tục
        </Button>
      </div>
    </form>
  );
}
