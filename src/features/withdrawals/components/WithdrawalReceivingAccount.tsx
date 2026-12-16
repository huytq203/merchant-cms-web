"use client";

import { Notice } from "@/components/page/Notice";
import { StatusBadge } from "@/components/page/StatusBadge";
import { bankAccountStatusLabel, bankAccountStatusTone, bankDisplayName } from "@/features/bank-accounts/utils/bank-mapper";
import type { WithdrawalCreateFlow } from "../hooks/use-withdrawal-create-flow";
import { describeWithdrawalError } from "../utils/withdrawal-errors";

type Props = Pick<WithdrawalCreateFlow, "receivingAccount" | "account"> & { hasSub: boolean };

/** TK nhận đang gán cho Sub (SRS v2: mỗi Sub đúng 1 TK), chỉ hiển thị; kèm trạng thái tải và lỗi tải. */
export function WithdrawalReceivingAccount({ receivingAccount, account, hasSub }: Props) {
  const loadError = receivingAccount.isError ? describeWithdrawalError(receivingAccount.error) : undefined;
  return (
    <>
      {hasSub && receivingAccount.isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải tài khoản nhận...</p>
      ) : null}
      {loadError ? <Notice tone="danger">{loadError}</Notice> : null}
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
    </>
  );
}
