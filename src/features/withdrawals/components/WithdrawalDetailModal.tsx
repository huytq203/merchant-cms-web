"use client";

import { DetailItem, DetailList, DetailModal, DetailSection } from "@/components/modal";
import { Notice } from "@/components/page/Notice";
import { StepProgress } from "@/components/page/StepProgress";
import { bankDisplayName } from "@/features/bank-accounts/utils/bank-mapper";
import { formatAmount, formatDate } from "@/lib/utils/helper";
import { EMPTY_VALUE, REQUEST_TYPE_LABELS } from "../constants/Withdrawal.constants";
import { useWithdrawalDetail } from "../hooks/use-withdrawal-detail";
import type { Withdrawal } from "../types/types";
import { WITHDRAWAL_STEPS, withdrawalNote, withdrawalStepStates } from "../utils/withdrawal-timeline";
import { pocketSourceLabel, withdrawalBreakdown } from "../utils/withdrawal-mapper";
import { WithdrawalStatusBadge } from "./WithdrawalStatusBadge";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; listed: Withdrawal | null };

const money = (value: number | null) => (value === null ? EMPTY_VALUE : formatAmount(value));

function WithdrawalSections({ withdrawal }: { withdrawal: Withdrawal }) {
  const note = withdrawalNote(withdrawal.status, withdrawal.awaitingManualPayout);
  const { setoff, fee, net, totalDebit } = withdrawalBreakdown(withdrawal);
  return (
    <div className="space-y-4">
      <div className="space-y-1 rounded-xl bg-secondary p-4">
        <p className="font-mono text-2xl font-bold tabular-nums text-brand-ink">{formatAmount(withdrawal.amount)}</p>
        {/* Thứ tự C2 (FR-MER-WITHDRAW-07): phí F tính trên G trước, rồi cấn trừ ký quỹ Q, cuối cùng thực nhận B. */}
        <p className="text-sm text-muted-foreground">
          Phí <b className="font-mono text-foreground">{money(fee)}</b> ·{" "}
          {setoff > 0 ? <>Cấn trừ ký quỹ <b className="font-mono text-foreground">{formatAmount(setoff)}</b> · </> : null}
          Thực nhận <b className="font-mono text-foreground">{money(net)}</b>
          {totalDebit !== null ? <> · Tổng trừ ví <b className="font-mono text-foreground">{formatAmount(totalDebit)}</b></> : null}
        </p>
      </div>
      <StepProgress
        label="Tiến trình yêu cầu"
        steps={WITHDRAWAL_STEPS}
        states={withdrawalStepStates(withdrawal.status)}
      />
      <Notice tone={note.tone}>{note.text}</Notice>
      <DetailSection title="Thông tin yêu cầu">
        <DetailList>
          <DetailItem label="Tài khoản nhận">
            {bankDisplayName(withdrawal.bankCode)} {withdrawal.bankAccountMasked}
          </DetailItem>
          <DetailItem label="Chủ tài khoản">{withdrawal.bankAccountName}</DetailItem>
          <DetailItem label="Hình thức">{REQUEST_TYPE_LABELS[withdrawal.requestType]}</DetailItem>
          {/* GĐ6: nguồn tiền đã bị trừ; lệnh trước GĐ6 không phân nguồn nên ẩn cả dòng thay vì hiện "—". */}
          {withdrawal.pocket ? <DetailItem label="Nguồn tiền">{pocketSourceLabel(withdrawal.pocket)}</DetailItem> : null}
          <DetailItem label="Ngày yêu cầu">{formatDate(withdrawal.createdAt)}</DetailItem>
          {/* Chưa chắc môi trường thật có trả mã tham chiếu NH (05/11): không có mã thì ẩn cả dòng,
              không hiện "Chưa có" để merchant khỏi tưởng lệnh còn thiếu bước. */}
          {withdrawal.bankRefId ? (
            <DetailItem label="Mã tham chiếu ngân hàng">{withdrawal.bankRefId}</DetailItem>
          ) : null}
          <DetailItem label="Cập nhật lần cuối">{formatDate(withdrawal.updatedAt)}</DetailItem>
          <DetailItem label="Ghi chú" wide>
            {withdrawal.reason ?? EMPTY_VALUE}
          </DetailItem>
        </DetailList>
      </DetailSection>
      {/* CC-02: lệnh ngăn khác lấy cả tiền nạp / hoàn trả; không có dòng quỹ thì ẩn cả mục. */}
      {withdrawal.funds && withdrawal.funds.length > 0 ? (
        <DetailSection title="Tiền nạp và hoàn trả">
          <ul className="divide-y divide-border text-sm">
            {withdrawal.funds.map((fund) => (
              <li key={fund.lotId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                <span className="min-w-0">
                  <span className="block font-medium">{fund.sourceTypeLabel}</span>
                  <span className="block break-words text-muted-foreground">
                    {[fund.sourceCode, fund.postedAt ? formatDate(fund.postedAt) : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="font-mono tabular-nums">{formatAmount(fund.included)}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-baseline justify-between gap-4 pt-2 text-sm font-semibold">
            <span>Tổng tiền nạp và hoàn trả</span>
            <span className="font-mono tabular-nums">{formatAmount(withdrawal.fundsTotal ?? withdrawal.funds.reduce((sum, fund) => sum + fund.included, 0))}</span>
          </p>
        </DetailSection>
      ) : null}
    </div>
  );
}

export function WithdrawalDetailModal({ open, onOpenChange, listed }: Props) {
  const { withdrawal, loadError } = useWithdrawalDetail(listed);
  return (
    <DetailModal
      open={open}
      onOpenChange={onOpenChange}
      header={{
        monogramInitials: "RT",
        title: "Chi tiết yêu cầu rút tiền",
        code: withdrawal?.transactionCode ?? "Chờ cấp mã",
        statusBadge: withdrawal ? <WithdrawalStatusBadge status={withdrawal.status} awaitingManualPayout={withdrawal.awaitingManualPayout} /> : undefined,
      }}
      sections={
        <>
          {withdrawal ? <WithdrawalSections withdrawal={withdrawal} /> : null}
          {loadError ? <Notice tone="danger">{loadError}</Notice> : null}
        </>
      }
    />
  );
}
