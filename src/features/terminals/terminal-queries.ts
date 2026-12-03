import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/http/api-client";
import { formatSubMerchantIds, parseSubMerchantIds } from "@/features/sub-merchants/utils/sub-merchant-ids";
import { terminalOverviewSchema, type TerminalOverview } from "@/features/payment-methods/schemas";
import { terminalApiRoot } from "./constants/terminal.constants";
import { terminalTypeSchema } from "./schemas";
import type { TerminalDetail, TerminalListFilter, TerminalListResult } from "./types";

type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseTerminalSearchParams(raw: RawSearchParams): TerminalListFilter {
  const numberParam = (value: string | string[] | undefined, fallback: number, max = Infinity) => {
    const parsed = typeof value === "string" ? Number(value) : NaN;
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : fallback;
  };
  const status = raw.status === "ACTIVE" || raw.status === "INACTIVE" || raw.status === "TERMINATED"
    ? raw.status
    : undefined;
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 100) : "";
  const subMerchantIds = parseSubMerchantIds(raw.subMerchantIds, raw.subMerchantId);
  const terminalType = terminalTypeSchema.safeParse(raw.terminalType);
  return {
    page: numberParam(raw.page, 1),
    pageSize: numberParam(raw.pageSize, 10, 100),
    ...(name ? { name } : {}),
    ...(status ? { status } : {}),
    ...(subMerchantIds.length > 0 ? { subMerchantIds } : {}),
    ...(terminalType.success ? { terminalType: terminalType.data } : {}),
  };
}

export const terminalQueries = {
  list: (filter: TerminalListFilter) => queryOptions({
    queryKey: ["terminals", "list", filter] as const,
    queryFn: () => apiClient.get<TerminalListResult>(terminalApiRoot, {
      query: {
        page: filter.page,
        pageSize: filter.pageSize,
        subMerchantIds: formatSubMerchantIds(filter.subMerchantIds),
        name: filter.name,
        status: filter.status,
        terminalType: filter.terminalType,
      },
    }),
  }),
  detail: (id: string) => queryOptions({
    queryKey: ["terminals", "detail", id] as const,
    queryFn: () => apiClient.get<TerminalDetail>(`${terminalApiRoot}/${encodeURIComponent(id)}`),
  }),
  overview: (id: string) => queryOptions({
    queryKey: ["terminals", "overview", id] as const,
    queryFn: async (): Promise<TerminalOverview> =>
      terminalOverviewSchema.parse(await apiClient.get<unknown>(`${terminalApiRoot}/${encodeURIComponent(id)}/overview`)),
    enabled: Boolean(id),
    staleTime: 30_000,
  }),
};
