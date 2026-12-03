import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getTerminal, getTerminalOverview } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getTerminal: vi.fn(),
  getTerminalOverview: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/terminals/terminal.service", () => ({ getTerminal, getTerminalOverview }));
import { GET } from "../route";

const id = "33333333-3333-4333-8333-333333333333";
const subMerchantId = "11111111-1111-4111-8111-111111111111";
const foreignId = "22222222-2222-4222-8222-222222222222";
const context = { params: Promise.resolve({ id }) };

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ subMerchantIds: [subMerchantId], permissions: ["VIEW_TERMINAL"] });
  getTerminal.mockResolvedValue({ success: true, data: { id, subMerchantId } });
  getTerminalOverview.mockResolvedValue({
    success: true,
    data: {
      terminalId: id,
      paymentMethods: [
        {
          code: "QR",
          label: "QR Code",
          enabled: true,
          source: "MASTER",
          available: false,
          suspendedAt: "MASTER",
          unavailableReason: "Tạm thời không khả dụng do hình thức thanh toán đang bị ngừng ở cấp Master",
        },
      ],
    },
  });
});

describe("terminal overview route (C14)", () => {
  it("hides a foreign terminal without calling overview", async () => {
    getTerminal.mockResolvedValue({ success: true, data: { id, subMerchantId: foreignId } });
    expect((await GET(new Request("http://localhost"), context)).status).toBe(404);
    expect(getTerminalOverview).not.toHaveBeenCalled();
  });

  it("returns payment method availability for an owned terminal", async () => {
    const response = await GET(new Request("http://localhost"), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      terminalId: id,
      paymentMethods: [{ code: "QR", enabled: true, available: false, suspendedAt: "MASTER" }],
    });
  });
});
