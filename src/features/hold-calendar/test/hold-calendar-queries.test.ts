import { afterEach, describe, expect, it, vi } from "vitest";
import {
  downloadHoldItemsCsv,
  HOLD_EXPORT_FALLBACK_MESSAGE,
  holdExportErrorMessage,
  HoldExportError,
} from "../hold-calendar-queries";

const filter = { state: "HOLDING" as const };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("holdExportErrorMessage", () => {
  it("ưu tiên detail của BE, sau đó message tiếng Việt của route", () => {
    expect(holdExportErrorMessage({ message: "MERCHANT_SCOPE_DENIED", detail: "Bạn không có quyền xem Sub này" }))
      .toBe("Bạn không có quyền xem Sub này");
    expect(holdExportErrorMessage({ message: "Ngày không hợp lệ" })).toBe("Ngày không hợp lệ");
  });

  it("dùng câu mặc định khi chỉ có mã kỹ thuật hoặc body không đọc được", () => {
    expect(holdExportErrorMessage({ message: "INTERNAL_ERROR" })).toBe(HOLD_EXPORT_FALLBACK_MESSAGE);
    expect(holdExportErrorMessage({ message: "HTTP_502" })).toBe(HOLD_EXPORT_FALLBACK_MESSAGE);
    expect(holdExportErrorMessage(null)).toBe(HOLD_EXPORT_FALLBACK_MESSAGE);
    expect(holdExportErrorMessage({})).toBe(HOLD_EXPORT_FALLBACK_MESSAGE);
  });
});

describe("downloadHoldItemsCsv", () => {
  it("không để lộ 'Failed to fetch' khi lỗi mạng", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const failure = downloadHoldItemsCsv(filter);
    await expect(failure).rejects.toBeInstanceOf(HoldExportError);
    await expect(downloadHoldItemsCsv(filter)).rejects.toThrow(HOLD_EXPORT_FALLBACK_MESSAGE);
  });

  it("hiện câu BE khi bị từ chối", async () => {
    const body = JSON.stringify({ message: "Bạn không có quyền thực hiện thao tác này" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status: 403 })));
    await expect(downloadHoldItemsCsv(filter)).rejects.toThrow("Bạn không có quyền thực hiện thao tác này");
  });

  it("body lỗi không phải JSON thì dùng câu mặc định", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Bad Gateway", { status: 502 })));
    await expect(downloadHoldItemsCsv(filter)).rejects.toThrow(HOLD_EXPORT_FALLBACK_MESSAGE);
  });
});
