import { beforeEach, describe, expect, it, vi } from "vitest";
import { subId } from "@/features/hold-calendar/test/fixtures";

const { getServerSession, exportHoldItems } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  exportHoldItems: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/hold-calendar/hold-calendar.service", () => ({ exportHoldItems }));
import { GET } from "../route";

const request = (query: string) => new Request(`http://localhost/api/v1/admin/hold-calendar/items/export${query}`);
const csvBytes = new TextEncoder().encode("\uFEFFMã đơn hàng,Trạng thái\nDH-1,Đang tạm giữ\n").buffer;

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ permissions: ["VIEW_HOLD"], merchantIds: ["m"], subMerchantIds: [] });
  exportHoldItems.mockResolvedValue({
    success: true,
    data: {
      body: csvBytes,
      contentType: "text/csv; charset=utf-8",
      contentDisposition: 'attachment; filename="khoan-tam-giu-20261203.csv"',
    },
  });
});

describe("hold items export route (TB-3)", () => {
  it("denies access without VIEW_HOLD before calling the BE", async () => {
    getServerSession.mockResolvedValue({ permissions: ["VIEW_BALANCE"], merchantIds: ["m"], subMerchantIds: [] });
    expect((await GET(request(""))).status).toBe(403);
    expect(exportHoldItems).not.toHaveBeenCalled();
  });

  it("exports holding items for all Subs by default with safe CSV headers", async () => {
    const response = await GET(request(""));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="khoan-tam-giu-20261203.csv"');
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(exportHoldItems).toHaveBeenCalledWith({ state: "HOLDING" });
  });

  it("passes subMerchantId, state and date range to the service", async () => {
    await GET(request(`?subMerchantId=${subId}&state=ALL&from=2026-10-07&to=2026-10-13`));
    expect(exportHoldItems).toHaveBeenCalledWith({
      subMerchantId: subId,
      state: "ALL",
      from: "2026-10-07",
      to: "2026-10-13",
    });
  });

  it("rejects invalid state, reversed dates, or malformed subMerchantId", async () => {
    expect((await GET(request("?state=UNKNOWN"))).status).toBe(400);
    expect((await GET(request("?from=2026-10-13&to=2026-10-07"))).status).toBe(400);
    expect((await GET(request("?subMerchantId=not-a-uuid"))).status).toBe(400);
    expect(exportHoldItems).not.toHaveBeenCalled();
  });

  it("preserves Vietnamese BE errors on export failure", async () => {
    exportHoldItems.mockResolvedValue({
      success: false,
      error: { status: 404, code: "RESOURCE_NOT_FOUND", message: "Không tìm thấy Sub-merchant" },
    });
    const response = await GET(request(`?subMerchantId=${subId}`));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: "Không tìm thấy Sub-merchant" });
  });
});
