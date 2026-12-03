import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getWithdrawalCutoffPreview } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getWithdrawalCutoffPreview: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/withdrawals/withdrawal.service", () => ({ getWithdrawalCutoffPreview }));
import { GET } from "../route";

const merchantId = "22222222-2222-4222-8222-222222222222";
const subMerchantId = "11111111-1111-4111-8111-111111111111";
const foreignSubId = "99999999-9999-4999-8999-999999999999";
const bankAccountId = "44444444-4444-4444-8444-444444444444";
const session = (permissions: string[], subMerchantIds = [subMerchantId]) => ({ merchantIds: [merchantId], subMerchantIds, permissions });
const call = (query = `?subMerchantId=${subMerchantId}&cutoffDate=2026-12-03`) =>
  GET(new Request(`http://localhost/api/v1/admin/withdrawals/cutoff-preview${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue(session(["VIEW_WITHDRAWAL"]));
  getWithdrawalCutoffPreview.mockResolvedValue({
    success: true,
    data: {
      merchantId,
      subMerchantId,
      cutoffDate: "2026-12-03",
      totalOrderCount: 2,
      totalGrossAmount: 3_500_000,
      anyRequiresZeroPayoutConfirmation: false,
      orders: [],
      skippedPockets: [],
    },
  });
});

describe("withdrawal cutoff-preview route (C1)", () => {
  it("trả 401 khi chưa đăng nhập và 403 khi thiếu VIEW_WITHDRAWAL hoặc Sub ngoài phạm vi", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    getServerSession.mockResolvedValue(session(["CREATE_WITHDRAWAL"]));
    expect((await call()).status).toBe(403);
    getServerSession.mockResolvedValue(session(["VIEW_WITHDRAWAL"]));
    expect((await call(`?subMerchantId=${foreignSubId}`)).status).toBe(403);
    expect(getWithdrawalCutoffPreview).not.toHaveBeenCalled();
  });

  it("chuyển tiếp subMerchantId, cutoffDate, bankAccountId hợp lệ", async () => {
    const res = await call(`?subMerchantId=${subMerchantId}&cutoffDate=2026-12-03&bankAccountId=${bankAccountId}`);
    expect(res.status).toBe(200);
    expect(getWithdrawalCutoffPreview).toHaveBeenCalledWith({
      subMerchantId,
      cutoffDate: "2026-12-03",
      bankAccountId,
    });
  });

  it("trả 400 cho tham số sai định dạng trước khi gọi BE", async () => {
    for (const query of ["", "?subMerchantId=abc", `?subMerchantId=${subMerchantId}&cutoffDate=2026-13-40`, `?subMerchantId=${subMerchantId}&bankAccountId=bad`]) {
      expect((await call(query)).status).toBe(400);
    }
    expect(getWithdrawalCutoffPreview).not.toHaveBeenCalled();
  });

  it("trả nguyên mã lỗi C3 khi Master/Sub bị khóa", async () => {
    getWithdrawalCutoffPreview.mockResolvedValue({
      success: false,
      error: { status: 409, code: "6471", message: "Điểm bán đang bị khóa nên không thể tạo lệnh rút" },
    });
    const response = await call();
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: "6471",
      message: "Điểm bán đang bị khóa nên không thể tạo lệnh rút",
    });
  });
});
