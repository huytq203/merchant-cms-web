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

/** Câu mặc định khi không xuất được file: lỗi mạng, BE không trả câu nghiệp vụ hoặc chỉ trả mã kỹ thuật. */
export const HOLD_EXPORT_FALLBACK_MESSAGE = "Không xuất được file khoản tạm giữ, vui lòng thử lại";

/** Tên mã kỹ thuật (`INTERNAL_ERROR`, `HTTP_502`…): không phải câu cho người dùng đọc. */
const TECHNICAL_CODE = /^[A-Z][A-Z0-9_]+$/;

/** Lỗi xuất file đã mang câu tiếng Việt hiển thị được; mọi lỗi khác (ví dụ "Failed to fetch") bị thay bằng câu mặc định. */
export class HoldExportError extends Error {
  constructor(message: string = HOLD_EXPORT_FALLBACK_MESSAGE) {
    super(message);
    this.name = "HoldExportError";
  }
}

function readText(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Chọn câu hiển thị từ body lỗi: ưu tiên `detail` (câu nghiệp vụ tiếng Việt của BE trong phong bì `RestApiResponse`),
 * rồi `message` của route Next (đã là câu tiếng Việt); `message` là mã kỹ thuật hoặc body không đọc được thì dùng câu mặc định.
 */
export function holdExportErrorMessage(body: unknown): string {
  if (typeof body !== "object" || body === null) return HOLD_EXPORT_FALLBACK_MESSAGE;
  const record = body as Record<string, unknown>;
  const detail = readText(record, "detail");
  if (detail) return detail;
  const message = readText(record, "message");
  return message && !TECHNICAL_CODE.test(message) ? message : HOLD_EXPORT_FALLBACK_MESSAGE;
}

/** Gọi endpoint xuất, tự làm mới phiên một lần khi 401; hết phiên hẳn thì chuyển sang trang đăng nhập lại. */
async function fetchHoldExport(url: string): Promise<Response> {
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
  return response;
}

function saveBlob(blob: Blob, contentDisposition: string | null): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = /filename="?([^";]+)"?/i.exec(contentDisposition ?? "")?.[1]?.trim() ?? "khoan-tam-giu.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/**
 * Tải file CSV khoản tạm giữ theo bộ lọc đang xem (TB-3, quyền VIEW_HOLD).
 * Mọi lỗi ném ra là {@link HoldExportError} mang câu tiếng Việt: câu nghiệp vụ của BE nếu có, còn lỗi mạng
 * ("Failed to fetch") hay mã lỗi kỹ thuật thì dùng câu mặc định.
 */
export async function downloadHoldItemsCsv(filter: HoldItemExportFilter): Promise<void> {
  const url = `/api${HOLD_ITEMS_ENDPOINT}/export?${buildHoldExportQuery(filter).toString()}`;
  let response: Response;
  let blob: Blob;
  try {
    response = await fetchHoldExport(url);
    if (!response.ok) {
      throw new HoldExportError(holdExportErrorMessage(await response.json().catch(() => null)));
    }
    blob = await response.blob();
  } catch (error) {
    if (error instanceof HoldExportError) throw error;
    // Lỗi mạng/đọc body: không lộ câu tiếng Anh của trình duyệt cho người dùng.
    throw new HoldExportError();
  }
  saveBlob(blob, response.headers.get("content-disposition"));
}
