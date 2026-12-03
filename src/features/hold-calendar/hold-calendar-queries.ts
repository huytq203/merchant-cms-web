import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/http/api-client";
import { holdItemPageSchema } from "./schemas";
import type { HoldItemExportFilter, HoldItemFilter, HoldItemPage } from "./types";

const HOLD_ITEMS_ENDPOINT = "/v1/admin/hold-calendar/items";

/** Danh sách từng khoản tạm giữ đi qua route Next (kiểm VIEW_HOLD, gắn token) rồi tới BE. */
export const holdCalendarQueries = {
  items: (filter: HoldItemFilter) => queryOptions({
    queryKey: ["hold-calendar", "items", filter] as const,
    queryFn: async (): Promise<HoldItemPage> =>
      holdItemPageSchema.parse(await apiClient.get<unknown>(HOLD_ITEMS_ENDPOINT, { query: { ...filter } })),
    staleTime: 30_000,
  }),
};

/** Dựng query string cho endpoint xuất CSV khoản tạm giữ (TB-3). */
export function buildHoldExportQuery(filter: HoldItemExportFilter): URLSearchParams {
  const params = new URLSearchParams({ state: filter.state });
  if (filter.subMerchantId) params.set("subMerchantId", filter.subMerchantId);
  if (filter.from) params.set("from", filter.from);
  if (filter.to) params.set("to", filter.to);
  return params;
}

/**
 * Tải file CSV khoản tạm giữ theo bộ lọc đang xem (TB-3, quyền VIEW_HOLD).
 * Giữ nguyên thông báo lỗi tiếng Việt của BE nếu từ chối hoặc lỗi mạng.
 */
export async function downloadHoldItemsCsv(filter: HoldItemExportFilter): Promise<void> {
  const url = `/api${HOLD_ITEMS_ENDPOINT}/export?${buildHoldExportQuery(filter).toString()}`;
  const send = () => fetch(url, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "text/csv, application/json" },
  });
  let response = await send();
  if (response.status === 401) {
    const refreshed = await fetch("/api/v1/admin/auth/refresh", { method: "POST", credentials: "include" }).then((r) => r.ok, () => false);
    if (refreshed) response = await send();
    if (response.status === 401) window.location.assign(new URL("/api/v1/admin/auth/session-expired", window.location.origin).href);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? "Không xuất được file khoản tạm giữ, vui lòng thử lại");
  }
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = /filename="?([^";]+)"?/i.exec(response.headers.get("content-disposition") ?? "")?.[1]?.trim() ?? "khoan-tam-giu.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
