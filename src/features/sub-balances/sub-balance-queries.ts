import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/http/api-client";
import type { SubBalanceReport } from "./types";

export const subBalanceQueries = {
  /** Read live from the ledger: no stale copy, so a dialog opened later shows the balance at that moment. */
  report: (subMerchantId: string) => queryOptions({
    queryKey: ["sub-balance", subMerchantId] as const,
    queryFn: () => apiClient.get<SubBalanceReport>(`/v1/admin/sub-balances/${subMerchantId}`),
    staleTime: 0,
  }),
};
