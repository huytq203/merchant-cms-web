import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getOrderCreationOptions } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getOrderCreationOptions: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/orders/order.service", () => ({ getOrderCreationOptions, getOrder: vi.fn() }));
import { GET } from "../route";

const session = (permissions: string[]) => ({
  merchantIds: ["22222222-2222-4222-8222-222222222222"],
  subMerchantIds: [],
  permissions,
});

beforeEach(() => {
  vi.clearAllMocks();
  getOrderCreationOptions.mockResolvedValue({
    success: true,
    data: { defaultBank: "VCB", issuingOptions: [{ paymentMethod: "QR", bankCode: "VCB", defaultValidityMinutes: 30, merchantExpiryAllowed: false }] },
  });
});

describe("order creation options route", () => {
  it("is only for users who can create orders", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    getServerSession.mockResolvedValue(session(["VIEW_ORDER"]));
    expect((await GET()).status).toBe(403);
    expect(getOrderCreationOptions).not.toHaveBeenCalled();
  });

  it("returns the issuing banks and expiry rules the BE will apply", async () => {
    getServerSession.mockResolvedValue(session(["CREATE_ORDER"]));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ defaultBank: "VCB", issuingOptions: [{ paymentMethod: "QR", bankCode: "VCB", defaultValidityMinutes: 30, merchantExpiryAllowed: false }] });
  });
});
