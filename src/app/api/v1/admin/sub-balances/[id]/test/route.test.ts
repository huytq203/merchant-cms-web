import { beforeEach, describe, expect, it, vi } from "vitest";
import { SUB_ID } from "@/features/sub-balances/test/movement-fixtures";

const { getServerSession, getSubBalance } = vi.hoisted(() => ({ getServerSession: vi.fn(), getSubBalance: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/sub-balances/sub-balance.service", () => ({ getSubBalance }));
import { GET } from "../route";

const get = (id = SUB_ID) => GET(new Request(`http://localhost/api/v1/admin/sub-balances/${id}`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ permissions: ["VIEW_BALANCE"], merchantIds: ["m"] });
  getSubBalance.mockResolvedValue({ success: true, data: { subMerchantId: SUB_ID, revenueBalance: 1500000 } });
});

describe("sub balance report route", () => {
  it("returns 401 without a session and 403 without VIEW_BALANCE, never touching the BE", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    getServerSession.mockResolvedValue({ permissions: ["MANAGE_SUB_MERCHANT"], merchantIds: ["m"] });
    expect((await get()).status).toBe(403);
    expect(getSubBalance).not.toHaveBeenCalled();
  });

  it("answers 404 for an id that is not a UUID", async () => {
    expect((await get("..%2fx")).status).toBe(404);
    expect(getSubBalance).not.toHaveBeenCalled();
  });

  it("returns the report of the requested Sub", async () => {
    const response = await get();
    expect(getSubBalance).toHaveBeenCalledWith(SUB_ID);
    expect(await response.json()).toEqual({ subMerchantId: SUB_ID, revenueBalance: 1500000 });
  });

  it("passes a Sub outside the session scope through as 404", async () => {
    getSubBalance.mockResolvedValue({ success: false, error: { status: 404, code: "NOT_FOUND", message: "x" } });
    expect((await get()).status).toBe(404);
  });
});
