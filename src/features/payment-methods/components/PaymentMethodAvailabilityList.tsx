"use client";

import { Notice } from "@/components/page/Notice";
import { Badge } from "@/components/ui/badge/Badge";
import { UNAVAILABLE_LABEL, type PaymentMethodStatusItem } from "../utils/payment-method-availability";

type Props = {
  items: readonly PaymentMethodStatusItem[];
  emptyMessage?: string;
};

/**
 * Danh sách phương thức thanh toán kèm trạng thái khả dụng/ngừng (C14, SRS (5) FR-MER-0615-03).
 * Giữ đủ danh sách đã bật; phương thức bị ngừng hiện badge "Tạm thời không khả dụng" kèm cấp ngừng.
 */
export function PaymentMethodAvailabilityList({
  items,
  emptyMessage = "Chưa cấu hình phương thức thanh toán.",
}: Props) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  }
  const firstSuspended = items.find((item) => !item.available);

  return (
    <div className="space-y-3">
      {firstSuspended?.reason ? (
        <Notice tone="warning">{firstSuspended.reason}</Notice>
      ) : null}
      <ul className="divide-y divide-border rounded-lg border border-border bg-background">
        {items.map((item) => (
          <li key={item.code} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
            <span className="font-medium text-foreground">{item.label}</span>
            {item.available ? (
              <Badge variant="soft-success">Khả dụng</Badge>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="soft-warning">{UNAVAILABLE_LABEL}</Badge>
                {item.suspendedLevelLabel ? (
                  <span className="text-xs text-muted-foreground">{`Ngừng ở cấp ${item.suspendedLevelLabel}`}</span>
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
