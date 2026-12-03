import "server-only";

import { readAccessToken } from "@/lib/auth/session-cookies";
import { pageSchema } from "@/lib/be/envelope";
import { classifyFetchError, toBeError } from "@/lib/be/errors";
import { merchantClient } from "@/lib/be/services";
import type { BeResult } from "@/lib/be/client";
import { getServerEnv } from "@/lib/env/server";
import { fail, ok } from "@/lib/http/result";
import { holdCalendarSchema, holdItemSchema } from "@/features/hold-calendar/schemas";
import type { HoldCalendar, HoldItemExportFilter, HoldItemFilter, HoldItemPage, HoldRange } from "@/features/hold-calendar/types";

// Merchant Portal endpoint: a Sub is readable by a session holding it or its Master; otherwise 404. Mục 14 (BE MR A):
// không truyền Sub = mọi Sub trong phạm vi phiên (`/hold-calendar`, `/hold-calendar/items`).
const HOLD_CALENDAR = "/api/v1/merchant/hold-calendar";
const FILE_TIMEOUT_MS = 30_000;

export type HoldCsvFile = { body: ArrayBuffer; contentType: string; contentDisposition: string | null };

const base = (subMerchantId: string | undefined) => (subMerchantId ? `${HOLD_CALENDAR}/${encodeURIComponent(subMerchantId)}` : HOLD_CALENDAR);

export function getHoldCalendar(subMerchantId: string | undefined, range: HoldRange): Promise<BeResult<HoldCalendar>> {
  return merchantClient().get({ path: base(subMerchantId), schema: holdCalendarSchema, query: { range } });
}

/** Từng khoản tạm giữ; trang của BE bắt đầu từ 1 như các danh sách Portal khác. */
export async function listHoldItems(filter: HoldItemFilter): Promise<BeResult<HoldItemPage>> {
  const result = await merchantClient().get({
    path: `${base(filter.subMerchantId)}/items`,
    schema: pageSchema(holdItemSchema),
    query: { state: filter.state, from: filter.from, to: filter.to, page: filter.page, size: filter.pageSize },
  });
  return result.success ? ok({ rows: result.data.content, total: result.data.totalElements }) : result;
}

/**
 * Xuất CSV khoản tạm giữ (TB-3, quyền VIEW_HOLD, không chứa cột kỹ thuật). Chuyển nguyên byte UTF-8 BOM từ BE.
 */
export async function exportHoldItems(filter: HoldItemExportFilter): Promise<BeResult<HoldCsvFile>> {
  const params = new URLSearchParams({ state: filter.state });
  if (filter.from) params.set("from", filter.from);
  if (filter.to) params.set("to", filter.to);
  const url = `${getServerEnv().MERCHANT_BASE_URL}${base(filter.subMerchantId)}/items/export?${params.toString()}`;
  let response: Response;
  try {
    const token = await readAccessToken();
    response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "text/csv, application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(FILE_TIMEOUT_MS),
    });
  } catch (error) {
    const failure = classifyFetchError(error);
    return fail(failure, failure.code);
  }
  if (!response.ok) {
    const failure = toBeError(response.status, await response.json().catch(() => undefined));
    return fail(failure, failure.code);
  }
  return ok({
    body: await response.arrayBuffer(),
    contentType: response.headers.get("content-type") ?? "text/csv; charset=utf-8",
    contentDisposition: response.headers.get("content-disposition"),
  });
}
