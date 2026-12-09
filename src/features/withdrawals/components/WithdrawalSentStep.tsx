"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button/Button";
import { DialogTitle } from "@/components/ui/dialog/Dialog";
import { formatAmount } from "@/lib/utils/helper";
import { EMPTY_VALUE } from "../constants/Withdrawal.constants";
import type { Withdrawal } from "../types/types";
import { orderTypeLabel, withdrawalBreakdown } from "../utils/withdrawal-mapper";
import { WithdrawalStatusBadge } from "./WithdrawalStatusBadge";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

type Props = {
  orders: readonly Withdrawal[];
  onViewDetail: (withdrawal: Withdrawal) => void;
  onClose: () => void;
};

function OrderSummaryCard({
  withdrawal,
  showOrderType,
  onViewDetail,
}: {
  withdrawal: Withdrawal;
  showOrderType: boolean;
  onViewDetail?: () => void;
}) {
  const { setoff, fee, net } = withdrawalBreakdown(withdrawal);
  return (
    <dl className="grid w-full gap-1.5 rounded-xl border border-border bg-secondary p-4 text-left">
      <Row label="Mã giao dịch">{withdrawal.transactionCode ?? "Chờ cấp mã"}</Row>
      {showOrderType && withdrawal.pocket ? <Row label="Loại lệnh">{orderTypeLabel(withdrawal)}</Row> : null}
      {/* Thứ tự C2: Số tiền rút (G) → Phí rút (F) → Cấn trừ ký quỹ (Q) → Thực nhận (B). */}
      <Row label="Số tiền rút">{formatAmount(withdrawal.amount)}</Row>
      <Row label="Phí rút">{fee === null ? EMPTY_VALUE : formatAmount(fee)}</Row>
      <Row label="Cấn trừ ký quỹ">{formatAmount(setoff)}</Row>
      <Row label="Thực nhận">{net === null ? EMPTY_VALUE : formatAmount(net)}</Row>
      <div className="flex items-center justify-between gap-4 text-sm">
        <dt className="text-muted-foreground">Trạng thái</dt>
        <dd><WithdrawalStatusBadge status={withdrawal.status} awaitingManualPayout={withdrawal.awaitingManualPayout} /></dd>
      </div>
      {onViewDetail ? (
        <div className="pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onViewDetail}>
            Xem chi tiết {withdrawal.transactionCode ?? orderTypeLabel(withdrawal)}
          </Button>
        </div>
      ) : null}
    </dl>
  );
}

/** Kết quả sau khi gửi thành công 1 lệnh hoặc 2 lệnh tách nguồn (Rút đến ngày). */
export function WithdrawalSentStep({ orders, onViewDetail, onClose }: Props) {
  const isBatch = orders.length > 1;
  const single = orders[0];
  if (!single) return null;

  return (
    <div className="grid justify-items-center gap-3 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
        <Check size={26} aria-hidden="true" />
      </span>
      <DialogTitle>{isBatch ? `Đã gửi ${orders.length} yêu cầu rút tiền` : "Đã gửi yêu cầu rút tiền"}</DialogTitle>
      <p className="text-sm text-muted-foreground">Yêu cầu đang chờ duyệt. Bạn theo dõi trạng thái trong danh sách.</p>
      <div className="grid w-full gap-2.5">
        {orders.map((order) => (
          <OrderSummaryCard
            key={order.id}
            withdrawal={order}
            showOrderType={isBatch}
            onViewDetail={isBatch ? () => onViewDetail(order) : undefined}
          />
        ))}
      </div>
      <div className="flex gap-2">
        {!isBatch ? (
          <Button type="button" variant="outline" onClick={() => onViewDetail(single)}>
            Xem chi tiết
          </Button>
        ) : null}
        <Button type="button" variant="solid" onClick={onClose}>
          Về danh sách
        </Button>
      </div>
    </div>
  );
}
