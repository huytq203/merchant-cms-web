import { HydrationBoundary } from "@tanstack/react-query";
import { redirect } from "next/navigation";
import { getRouteTitle } from "@/app/(cms)/_layout/constants/route.constants";
import { PageHeader } from "@/components/page/PageHeader";
import { AccessDenied } from "@/features/auth/components/access-denied";
import { hasPermission } from "@/features/auth/permissions";
import { LedgerTransactionsContainer } from "@/features/ledger-transactions/components/LedgerTransactionsContainer";
import { ledgerTransactionQueries } from "@/features/ledger-transactions/ledger-transaction-queries";
import { parseLedgerSearchParams } from "@/features/ledger-transactions/utils/ledger-filter";
import { OrderPageTabs, type OrderPageTab } from "@/features/orders/components/OrderPageTabs";
import { OrdersContainer } from "@/features/orders/components/OrdersContainer";
import { orderQueries, parseOrderSearchParams } from "@/features/orders/order-queries";
import { getServerSession } from "@/lib/auth/session";
import { prefetchDehydrated, unwrapOrRedirect } from "@/lib/query/prefetch";
import { listLedgerTransactions } from "@/server/modules/ledger-transactions/ledger-transaction.service";
import { listOrders } from "@/server/modules/orders/order.service";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Màn Đơn hàng với hai tab (04/12/2026): "Đơn hàng" (VIEW_ORDER) và "Giao dịch merchant" đọc từ sổ phụ
 * (VIEW_TRANSACTION). Chỉ tab đang mở được tải trước ở server.
 */
export default async function OrdersPage({ searchParams }: Props) {
  const user = await getServerSession();
  if (!user) redirect("/api/v1/admin/auth/session-expired");
  const available: OrderPageTab[] = [];
  if (hasPermission(user.permissions, "VIEW_ORDER")) available.push("orders");
  if (hasPermission(user.permissions, "VIEW_TRANSACTION")) available.push("ledger");
  if (available.length === 0) return <AccessDenied />;
  const raw = await searchParams;
  const tab: OrderPageTab = raw.tab === "ledger" && available.includes("ledger") ? "ledger" : (available[0] ?? "orders");
  const tabs = <OrderPageTabs current={tab} available={available} />;

  if (tab === "ledger") {
    const filter = parseLedgerSearchParams(raw);
    const state = await prefetchDehydrated(async (client) => {
      await client.prefetchQuery({
        ...ledgerTransactionQueries.list(filter),
        queryFn: async () => unwrapOrRedirect(await listLedgerTransactions(filter)),
      });
    });
    return (
      <HydrationBoundary state={state}>
        <div className="space-y-5">
          <PageHeader title={getRouteTitle("/order")} />
          {tabs}
          <LedgerTransactionsContainer filter={filter} />
        </div>
      </HydrationBoundary>
    );
  }

  const filter = parseOrderSearchParams(raw);
  const state = await prefetchDehydrated(async (client) => {
    await client.prefetchQuery({
      ...orderQueries.list(filter),
      queryFn: async () => unwrapOrRedirect(await listOrders(filter)),
    });
  });
  const abilities = {
    canCreate: hasPermission(user.permissions, "CREATE_ORDER"),
    canCancel: hasPermission(user.permissions, "CANCEL_ORDER"),
    canRefund: hasPermission(user.permissions, "CREATE_REFUND"),
    canViewRefunds: hasPermission(user.permissions, "VIEW_REFUND"),
    canDispute: hasPermission(user.permissions, "CREATE_DISPUTE"),
  };
  return (
    <HydrationBoundary state={state}>
      <OrdersContainer filter={filter} abilities={abilities} tabs={tabs} />
    </HydrationBoundary>
  );
}
