"use client";

import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Notice } from "@/components/page/Notice";
import { Button } from "@/components/ui/button/Button";
import { formatAmount } from "@/lib/utils/helper";
import { describeWithdrawalError, isHardWithdrawalBlockerError } from "../utils/withdrawal-errors";
import type { WithdrawalBalance, WithdrawalPreview } from "../types/types";

type Props = {
  balance: UseQueryResult<WithdrawalBalance>;
  hasSub: boolean;
  blocker: string | null;
  /** C1 + C2: khi người dùng nhập số tiền tùy chỉnh ở chế độ BY_AMOUNT, hiển thị kết quả xem trước từ `/preview`. */
  preview?: UseQueryResult<WithdrawalPreview>;
  usePreview?: boolean;
};

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-mono text-lg font-bold tabular-nums" : "font-mono tabular-nums"}>{value}</dd>
    </div>
  );
}

function Frame({ children, busy = false }: { children: ReactNode; busy?: boolean }) {
  return (
    <section aria-label="Số tiền sẵn sàng rút" aria-busy={busy} className="space-y-2 rounded-xl border border-border bg-card p-4">
      {children}
    </section>
  );
}

/** Phí/thực nhận chưa tính được vì Sub chưa có TK nhận (phí theo ngân hàng của TK): nói rõ, không hiện 0. */
const AWAITING_ACCOUNT = "Chưa có tài khoản nhận";

function ErrorView({ error, isFetching, onRetry }: { error: unknown; isFetching: boolean; onRetry: () => void }) {
  // C3 (Master/Sub bị khóa/chấm dứt) & SRS v2 (5736/5738): lỗi chặn nghiệp vụ cứng, hiện nguyên văn BE, không nút thử lại.
  if (isHardWithdrawalBlockerError(error)) {
    return <Notice tone="warning">{describeWithdrawalError(error)}</Notice>;
  }
  return (
    <Frame>
      <p role="alert" className="text-sm text-danger">{describeWithdrawalError(error)}</p>
      <Button type="button" variant="outline" size="sm" isLoading={isFetching} onClick={onRetry}>
        Thử lại
      </Button>
    </Frame>
  );
}

function PreviewBreakdown({ preview }: { preview: UseQueryResult<WithdrawalPreview> }) {
  if (preview.isError) {
    return <ErrorView error={preview.error} isFetching={preview.isFetching} onRetry={() => void preview.refetch()} />;
  }
  const data = preview.data;
  if (!data) {
    return <Frame busy><p className="text-sm text-muted-foreground">Đang tính phí và thực nhận...</p></Frame>;
  }
  return (
    <Frame>
      {/* Thứ tự C2 (FR-MER-WITHDRAW-07): Số tiền rút (G) → Phí rút (F trên G) → Cấn trừ ký quỹ (Q) → Thực nhận (B). */}
      <dl className="divide-y divide-border">
        <Row label="Số tiền rút" value={formatAmount(data.grossAmount)} strong />
        <Row label="Phí rút tạm tính" value={formatAmount(data.feeAmount)} />
        <Row label="Cấn trừ ký quỹ" value={formatAmount(data.escrowSetoffAmount)} />
        <Row label="Thực nhận" value={formatAmount(Math.max(0, data.netPayoutAmount))} strong />
        {data.shortfallAfter > 0 ? <Row label="Ký quỹ còn thiếu sau lệnh này" value={formatAmount(data.shortfallAfter)} /> : null}
      </dl>
      {data.requiresZeroPayoutConfirmation ? (
        <Notice tone="warning">Thực nhận bằng 0: bạn sẽ cần xác nhận riêng ở bước xem lại trước khi gửi OTP.</Notice>
      ) : null}
    </Frame>
  );
}

/** Hiển thị số liệu rút của một Sub hoặc một nguồn theo đúng thứ tự C2 (Phí F trước Cấn trừ ký quỹ Q). */
export function WithdrawalBalancePanel({ balance, hasSub, blocker, preview, usePreview = false }: Props) {
  if (!hasSub) {
    return <Notice tone="info">Chọn Sub-merchant để xem số tiền sẵn sàng rút.</Notice>;
  }
  if (usePreview && preview) {
    return <PreviewBreakdown preview={preview} />;
  }
  if (balance.isError) {
    return <ErrorView error={balance.error} isFetching={balance.isFetching} onRetry={() => void balance.refetch()} />;
  }
  const data = balance.data;
  if (!data) return <Frame busy><p className="text-sm text-muted-foreground">Đang tải số dư...</p></Frame>;
  // Chỉ hiện dòng thiếu ký quỹ trước/sau khi ký quỹ Master thực sự đang thiếu.
  const showShortfall = (data.escrowShortfallBefore ?? 0) > 0;
  return (
    <Frame>
      {/* Thứ tự C2: Số tiền rút (G) → Phí rút (F) → Cấn trừ ký quỹ (Q) → Thực nhận (B). */}
      <dl className="divide-y divide-border">
        <Row label="Số tiền rút (toàn bộ khoản sẵn sàng)" value={formatAmount(data.readyAmount)} strong />
        <Row label="Phí rút tạm tính" value={data.fee === null ? AWAITING_ACCOUNT : formatAmount(data.fee)} />
        {showShortfall ? <Row label="Ký quỹ còn thiếu trước khi rút" value={formatAmount(data.escrowShortfallBefore ?? 0)} /> : null}
        <Row label="Cấn trừ ký quỹ" value={formatAmount(data.setoff)} />
        <Row
          label="Thực nhận"
          value={data.netReceived === null ? AWAITING_ACCOUNT : formatAmount(Math.max(0, data.netReceived))}
          strong
        />
        {showShortfall ? <Row label="Ký quỹ còn thiếu sau lệnh này" value={formatAmount(data.escrowShortfallAfter ?? 0)} /> : null}
      </dl>
      <dl className="divide-y divide-border border-t border-border pt-1 text-muted-foreground">
        <Row label="Số dư khả dụng" value={formatAmount(data.availableBalance)} />
        <Row label="Đang giữ" value={formatAmount(data.heldBalance)} />
        <Row label="Chờ quyết toán" value={formatAmount(data.pendingSettlement)} />
        <Row
          label="Hạn mức rút còn lại hôm nay"
          value={data.dailyLimitRemaining === null ? "Không giới hạn" : formatAmount(data.dailyLimitRemaining)}
        />
      </dl>
      {blocker ? <Notice tone="warning">{blocker}</Notice> : null}
    </Frame>
  );
}
