"use client";

import { useQuery } from "@tanstack/react-query";
import { subBalanceQueries } from "@/features/sub-balances/sub-balance-queries";
import { formatAmount } from "@/lib/utils/helper";

/**
 * SRS "Khóa Sub-Merchant" mục 3: số dư doanh thu tại lúc mở hộp, để cân nhắc rủi ro trước khi khóa.
 * Only informs: a failed read never blocks the lock.
 */
export function LockBalanceLine({ subMerchantId }: { subMerchantId: string }) {
  const balance = useQuery(subBalanceQueries.report(subMerchantId));
  let value: string;
  if (balance.isPending) value = "Đang tải…";
  else if (balance.isError) value = "Chưa tải được";
  else value = formatAmount(balance.data.revenueBalance);

  return (
    <p className="flex items-baseline justify-between gap-3 rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm">
      <span className="text-muted-foreground">Số dư doanh thu hiện tại</span>
      <span aria-live="polite" className="font-semibold tabular-nums text-foreground">{value}</span>
    </p>
  );
}
