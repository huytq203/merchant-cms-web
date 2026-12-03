import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getEffectivePaymentMethods } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getEffectivePaymentMethods: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/payment-methods/payment-method.service", () => ({ getEffectivePaymentMethods }));
import { GET } from "../route";

const subId = "11111111-1111-4111-8111-111111111111";
const req = (query: string) => new Request(`http://localhost/api/v1/admin/payment-methods${query}`);

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ permissions: ["CREATE_ORDER"], merchantIds: [], subMerchantIds: [subId] });
  getEffectivePaymentMethods.mockResolvedValue({
    success: true,
    data: {
      masterMerchantId: null,
      subMerchantId: subId,
      terminalId: null,
      source: "MASTER",
      configured: true,
      active: false,
      suspendedAt: "MASTER",
      enabledMethods: ["QR"],
      acceptingMethods: [],
      methodAvailability: [{ method: "QR", available: false, suspendedAt: "MASTER", reason: "Tạm thời không khả dụng" }],
    },
  });
});

describe("payment methods portal route (C14)", () => {
  it("requires session and an allowed permission", async () => {
    getServerSession.mockResolvedValueOnce(null).mockResolvedValueOnce({ permissions: ["VIEW_HOLD"] });
    expect((await GET(req(`?subMerchantId=${subId}`))).status).toBe(401);
    expect((await GET(req(`?subMerchantId=${subId}`))).status).toBe(403);
    expect(getEffectivePaymentMethods).not.toHaveBeenCalled();
  });

  it("rejects empty scope or malformed UUID with 400", async () => {
    expect((await GET(req(""))).status).toBe(400);
    expect((await GET(req("?subMerchantId=not-a-uuid"))).status).toBe(400);
    expect(getEffectivePaymentMethods).not.toHaveBeenCalled();
  });

  it("forwards scope parameters and returns suspended method availability", async () => {
    const response = await GET(req(`?subMerchantId=${subId}`));
    expect(response.status).toBe(200);
    expect(getEffectivePaymentMethods).toHaveBeenCalledWith({ subMerchantId: subId });
    expect(await response.json()).toMatchObject({ active: false, suspendedAt: "MASTER" });
  });
});
