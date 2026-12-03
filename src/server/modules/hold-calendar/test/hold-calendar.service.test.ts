import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mswServer } from "@/test/msw";
import { subId } from "@/features/hold-calendar/test/fixtures";
import { exportHoldItems } from "../hold-calendar.service";

vi.mock("@/lib/auth/session-cookies", () => ({ readAccessToken: async () => "token-1" }));

const base = "https://merchant.test/api/v1/merchant/hold-calendar";

beforeEach(() => {
  vi.stubEnv("MERCHANT_BASE_URL", "https://merchant.test");
  vi.stubEnv("IDENTITY_BASE_URL", "https://identity.test");
});

describe("hold calendar export service (TB-3)", () => {
  it("requests the all-Subs export endpoint with state and date range", async () => {
    let seenUrl = "";
    let seenAuth = "";
    mswServer.use(
      http.get(`${base}/items/export`, ({ request }) => {
        seenUrl = request.url;
        seenAuth = request.headers.get("authorization") ?? "";
        return new HttpResponse("\uFEFFMã đơn hàng\nDH-1\n", {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="khoan-tam-giu.csv"',
          },
        });
      }),
    );

    const result = await exportHoldItems({ state: "ALL", from: "2026-10-01", to: "2026-10-31" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(new TextDecoder().decode(result.data.body)).toContain("Mã đơn hàng");
      expect(result.data.contentDisposition).toBe('attachment; filename="khoan-tam-giu.csv"');
    }
    expect(seenUrl).toBe(`${base}/items/export?state=ALL&from=2026-10-01&to=2026-10-31`);
    expect(seenAuth).toBe("Bearer token-1");
  });

  it("requests the Sub-scoped export endpoint when subMerchantId is set", async () => {
    let seenUrl = "";
    mswServer.use(
      http.get(`${base}/${subId}/items/export`, ({ request }) => {
        seenUrl = request.url;
        return new HttpResponse("Mã đơn hàng\n", { headers: { "content-type": "text/csv; charset=utf-8" } });
      }),
    );

    const result = await exportHoldItems({ subMerchantId: subId, state: "HOLDING" });
    expect(result.success).toBe(true);
    expect(seenUrl).toBe(`${base}/${subId}/items/export?state=HOLDING`);
  });

  it("maps BE error responses with their Vietnamese message", async () => {
    mswServer.use(
      http.get(`${base}/items/export`, () =>
        HttpResponse.json(
          { success: false, message: "ACCESS_DENIED", detail: "Bạn không có quyền xuất dữ liệu tạm giữ" },
          { status: 403 },
        ),
      ),
    );

    const result = await exportHoldItems({ state: "HOLDING" });
    expect(result).toMatchObject({
      success: false,
      error: { status: 403, message: "Bạn không có quyền xuất dữ liệu tạm giữ" },
    });
  });
});
