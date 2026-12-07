"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs/Tabs";

export type OrderPageTab = "orders" | "ledger";

type Props = {
  current: OrderPageTab;
  /** Tab nào hiện tuỳ quyền: Đơn hàng cần VIEW_ORDER, Giao dịch merchant cần VIEW_TRANSACTION. */
  available: readonly OrderPageTab[];
};

const LABELS: Record<OrderPageTab, string> = { orders: "Đơn hàng", ledger: "Giao dịch merchant" };

/**
 * Hai tab của màn Đơn hàng (04/12/2026). Tab sống trên URL (`?tab=ledger`) để server chỉ tải dữ liệu của tab đang mở;
 * đổi tab bỏ bộ lọc cũ vì mỗi tab có bộ lọc riêng. Chỉ có một tab thì không hiện thanh tab.
 */
export function OrderPageTabs({ current, available }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  // Đổi tab tải lại trang ở server; mờ thanh tab trong lúc chờ để người dùng biết đã nhận lần bấm.
  const [isPending, startTransition] = useTransition();
  if (available.length < 2) return null;
  return (
    <Tabs
      value={current}
      aria-busy={isPending}
      className={isPending ? "opacity-60" : undefined}
      onValueChange={(value) =>
        startTransition(() => router.push(value === "ledger" ? `${pathname}?tab=ledger` : pathname))
      }
    >
      <TabsList>
        {available.map((tab) => (
          <TabsTrigger key={tab} value={tab}>{LABELS[tab]}</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
