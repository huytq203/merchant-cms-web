import { queryOptions } from "@tanstack/react-query";
import { ApiError } from "@/lib/http/api-client";
import type { LedgerListFilter, LedgerListResult } from "./schemas/ledger-transaction.schema";
import { toLedgerSearchParams } from "./utils/ledger-filter";

const readMessage = (body: unknown): string =>
  typeof body === "object" && body !== null && "message" in body && typeof body.message === "string"
    ? body.message
    : "Không tải được giao dịch. Vui lòng thử lại.";

/** Gọi route proxy của Portal; lỗi mang câu tiếng Việt của BE (400 bộ lọc, 503 sổ phụ chưa trả lời). */
async function ledgerRequest(filter: LedgerListFilter): Promise<LedgerListResult> {
  const response = await fetch(`/api/v1/admin/ledger-transactions?${toLedgerSearchParams(filter)}`, {
    credentials: "include",
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, readMessage(body));
  return body as LedgerListResult;
}

export const ledgerTransactionQueries = {
  list: (filter: LedgerListFilter) => queryOptions({
    queryKey: ["ledger-transactions", "list", filter] as const,
    queryFn: () => ledgerRequest(filter),
  }),
};
