"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Notice } from "@/components/page/Notice";
import { StatusBadge } from "@/components/page/StatusBadge";
import { Button } from "@/components/ui/button/Button";
import { DatePicker } from "@/components/ui/datepicker/DatePicker";
import { formatAmount } from "@/lib/utils/helper";
import { POCKET_ORDER_LABELS, POCKET_SOURCE_LABELS } from "../constants/Withdrawal.constants";
import type { SkippedPocket, WithdrawalCutoffPreview, WithdrawalPreview } from "../types/types";
import { describeWithdrawalError, isHardWithdrawalBlockerError } from "../utils/withdrawal-errors";

type Props = {
  cutoffDate: string;
  onCutoffDateChange: (next: string) => void;
  preview: UseQueryResult<WithdrawalCutoffPreview>;
};

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-mono font-semibold tabular-nums" : "font-mono tabular-nums"}>{value}</dd>
    </div>
  );
}

/** Một lệnh trong bản xem trước "Rút đến ngày" (hiển thị theo thứ tự C2: G → F → Q → B). */
export function CutoffOrderCard({ order, index }: { order: WithdrawalPreview; index: number }) {
  const pocket = order.pocket;
  const orderTitle = pocket ? POCKET_ORDER_LABELS[pocket] : `Lệnh #${index + 1}`;
  const sourceTitle = pocket ? POCKET_SOURCE_LABELS[pocket] : "Nguồn tiền";

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{orderTitle}</p>
          <p className="text-xs text-muted-foreground">{sourceTitle}</p>
        </div>
        {order.requiresZeroPayoutConfirmation ? <StatusBadge label="Thực nhận bằng 0" tone="warning" /> : null}
      </div>
      <dl className="divide-y divide-border">
        <Line label="Số tiền rút" value={formatAmount(order.grossAmount)} strong />
        <Line label="Phí rút tạm tính" value={formatAmount(order.feeAmount)} />
        <Line label="Cấn trừ ký quỹ" value={formatAmount(order.escrowSetoffAmount)} />
        <Line label="Thực nhận" value={formatAmount(Math.max(0, order.netPayoutAmount))} strong />
        {order.shortfallAfter > 0 ? <Line label="Ký quỹ còn thiếu sau lệnh này" value={formatAmount(order.shortfallAfter)} /> : null}
      </dl>
    </div>
  );
}

/** Danh sách nguồn bị bỏ qua khi rút đến ngày (kèm nguyên văn lý do tiếng Việt từ BE). */
export function SkippedPocketsNotice({ skipped }: { skipped: readonly SkippedPocket[] }) {
  if (skipped.length === 0) return null;
  return (
    <Notice tone="info">
      <p className="font-medium">Nguồn tiền không tạo lệnh ở ngày chốt này:</p>
      <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
        {skipped.map((item) => (
          <li key={item.pocket}>
            <b>{item.pocketLabel}</b>: {item.reasonMessage}
          </li>
        ))}
      </ul>
    </Notice>
  );
}

/**
 * C1 (SRS 5 FR-MER-WITHDRAW-01/02): màn chọn ngày chốt và xem trước 0, 1 hoặc 2 lệnh tách nguồn
 * (`WALLET` trước, `OTHER` sau, cấn trừ ký quỹ nối tiếp) kèm các nguồn bị bỏ qua.
 */
export function WithdrawalCutoffPreviewPanel({ cutoffDate, onCutoffDateChange, preview }: Props) {
  const data = preview.data;

  return (
    <section aria-label="Xem trước rút đến ngày" className="space-y-3">
      <DatePicker
        mode="single"
        label="Ngày chốt"
        value={cutoffDate ? parseISO(cutoffDate) : undefined}
        onChange={(selected) => {
          if (selected instanceof Date) onCutoffDateChange(format(selected, "yyyy-MM-dd"));
        }}
        placeholder="Chọn ngày chốt"
        description="Hệ thống tách tối đa 2 lệnh theo nguồn (Ví trước, Thu-chi hộ khác sau) và xác thực bằng 1 mã OTP."
      />
      {preview.isError ? (
        isHardWithdrawalBlockerError(preview.error) ? (
          <Notice tone="warning">{describeWithdrawalError(preview.error)}</Notice>
        ) : (
          <div className="space-y-2 rounded-xl border border-border bg-card p-4">
            <p role="alert" className="text-sm text-danger">{describeWithdrawalError(preview.error)}</p>
            <Button type="button" variant="outline" size="sm" isLoading={preview.isFetching} onClick={() => void preview.refetch()}>
              Thử lại
            </Button>
          </div>
        )
      ) : !data ? (
        <div aria-busy="true" className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Đang xem trước lệnh rút đến ngày...</p>
        </div>
      ) : data.orders.length === 0 ? (
        <div className="space-y-2">
          <Notice tone="warning">Không có nguồn tiền nào đủ điều kiện rút đến ngày {data.cutoffDate}.</Notice>
          <SkippedPocketsNotice skipped={data.skippedPockets} />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm">
            <span>Dự kiến tạo <b>{data.totalOrderCount} lệnh</b></span>
            <span className="font-mono font-semibold tabular-nums">Tổng rút {formatAmount(data.totalGrossAmount)}</span>
          </div>
          <div className="space-y-2.5">
            {data.orders.map((order, index) => (
              <CutoffOrderCard key={order.pocket ?? index} order={order} index={index} />
            ))}
          </div>
          <SkippedPocketsNotice skipped={data.skippedPockets} />
          {data.anyRequiresZeroPayoutConfirmation ? (
            <Notice tone="warning">Có lệnh có số tiền thực nhận bằng 0: bạn sẽ cần xác nhận riêng ở bước xem lại trước khi gửi OTP.</Notice>
          ) : null}
        </div>
      )}
    </section>
  );
}
