"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { ResultCard } from "@/components/page/ResultCard";
import { ResultState } from "@/components/page/ResultState";
import { Table } from "@/components/ui/table/Table";
import { getLedgerTransactionColumns } from "../columns/LedgerTransaction.column";
import { ledgerTransactionQueries } from "../ledger-transaction-queries";
import type { LedgerFilterValues, LedgerListFilter } from "../schemas/ledger-transaction.schema";
import { toLedgerSearchParams } from "../utils/ledger-filter";
import { LedgerTransactionFilter } from "./LedgerTransactionFilter";

/** Tab của màn Đơn hàng; giữ trên URL để F5/back mở lại đúng tab. */
export const LEDGER_TAB = "ledger";

const filterKey = (filter: LedgerListFilter) => toLedgerSearchParams({ ...filter, page: 1 }).toString();

/**
 * Tab "Giao dịch merchant" (04/12/2026): biến động số dư của các điểm bán theo sổ phụ — tiền vào khi đơn được thanh
 * toán, quyết toán T+N, tạm giữ, rút, hoàn, đóng băng, ký quỹ, chi hộ. Đơn chưa thanh toán không có dòng ở đây.
 */
export function LedgerTransactionsContainer({ filter }: { filter: LedgerListFilter }) {
  const router = useRouter();
  const pathname = usePathname();
  const list = useQuery(ledgerTransactionQueries.list(filter));
  const navigate = (next: LedgerListFilter) => {
    const params = toLedgerSearchParams(next);
    params.set("tab", LEDGER_TAB);
    router.push(`${pathname}?${params}`);
  };
  const search = (values: LedgerFilterValues) => navigate({ page: 1, pageSize: filter.pageSize, ...values });

  return (
    <div className="space-y-5">
      <LedgerTransactionFilter key={filterKey(filter)} initial={filter} onSearch={search} />
      <ResultCard>
        {list.isPending ? <ResultState state="loading" /> : null}
        {list.isError ? <ResultState state="error" errorMessage={list.error.message} onRetry={() => void list.refetch()} /> : null}
        {list.data?.rows.length === 0 ? (
          <ResultState state="empty" emptyMessage="Không có giao dịch nào trong khoảng thời gian này" />
        ) : null}
        {list.data?.rows.length ? (
          <Table
            data={list.data.rows}
            columns={getLedgerTransactionColumns(filter.page, filter.pageSize)}
            labels={{ empty: "Không có giao dịch" }}
            pagination={{
              total: list.data.total,
              current: filter.page,
              pageSize: filter.pageSize,
              onChange: (page, pageSize) => navigate({ ...filter, page, pageSize }),
            }}
          />
        ) : null}
      </ResultCard>
    </div>
  );
}
