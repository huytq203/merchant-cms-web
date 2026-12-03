import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getWithdrawalPreview } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getWithdrawalPreview: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/withdrawals/withdrawal.service", () => ({ getWithdrawalPreview }));
import { GET } from "../route";

const merchantId = "22222222-2222-4222-8222-222222222222";
const subMerchantId = "11111111-1111-4111-8111-111111111111";
const foreignSubId = "99999999-9999-4999-8999-999999999999";
const bankAccountId = "44444444-4444-4444-8444-444444444444";
const session = (permissions: string[], subMerchantIds = [subMerchantId]) => ({ merchantIds: [merchantId], subMerchantIds, permissions });
const call = (query = `?subMerchantId=${subMerchantId}&withdrawalMode=BY_AMOUNT&amount=1000000&pocket=WALLET`) =>
  GET(new Request(`http://localhost/api/v1/admin/withdrawals/preview${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue(session(["VIEW_WITHDRAWAL"]));
  getWithdrawalPreview.mockResolvedValue({
    success: true,
    data: { grossAmount: 1_000_000, feeAmount: 5_500, escrowSetoffAmount: 0, netPayoutAmount: 994_500, requiresZeroPayoutConfirmation: false },
  });
});

describe("withdrawal preview route (C1 + C2)", () => {
  it("trả 401 khi chưa đăng nhập và 403 khi thiếu VIEW_WITHDRAWAL", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    getServerSession.mockResolvedValue(session(["CREATE_WITHDRAWAL"]));
    expect((await call()).status).toBe(403);
    expect(getWithdrawalPreview).not.toHaveBeenCalled();
  });

  it("chặn Sub ngoài phạm vi phiên trước khi gọi BE", async () => {
    expect((await call(`?subMerchantId=${foreignSubId}&withdrawalMode=BY_AMOUNT&amount=500000`)).status).toBe(403);
    expect(getWithdrawalPreview).not.toHaveBeenCalled();
  });

  it("chuyển tiếp đầy đủ tham số hợp lệ cho BY_AMOUNT và BY_CUTOFF_DATE", async () => {
    const res = await call(`?subMerchantId=${subMerchantId}&withdrawalMode=BY_AMOUNT&amount=1000000&pocket=WALLET&bankAccountId=${bankAccountId}`);
    expect(res.status).toBe(200);
    expect(getWithdrawalPreview).toHaveBeenCalledWith({
      subMerchantId,
      withdrawalMode: "BY_AMOUNT",
      amount: 1_000_000,
      pocket: "WALLET",
      bankAccountId,
    });
    const res2 = await call(`?subMerchantId=${subMerchantId}&withdrawalMode=BY_CUTOFF_DATE&cutoffDate=2026-12-03&pocket=OTHER`);
    expect(res2.status).toBe(200);
    expect(getWithdrawalPreview).toHaveBeenLastCalledWith({
      subMerchantId,
      withdrawalMode: "BY_CUTOFF_DATE",
      cutoffDate: "2026-12-03",
      pocket: "OTHER",
    });
  });

  it("trả 400 cho tham số sai định dạng trước khi gọi BE", async () => {
    for (const query of [
      "",
      "?subMerchantId=bad",
      `?subMerchantId=${subMerchantId}&withdrawalMode=UNKNOWN`,
      `?subMerchantId=${subMerchantId}&amount=0`,
      `?subMerchantId=${subMerchantId}&amount=12.5`,
      `?subMerchantId=${subMerchantId}&cutoffDate=03/12/2026`,
      `?subMerchantId=${subMerchantId}&pocket=BOTH`,
    ]) {
      expect((await call(query)).status).toBe(400);
    }
    expect(getWithdrawalPreview).not.toHaveBeenCalled();
  });

  it("giữ nguyên mã lỗi nghiệp vụ và câu tiếng Việt từ BE (ví dụ 6473 vượt khả dụng, 6470 Master khóa)", async () => {
    getWithdrawalPreview.mockResolvedValue({
      success: false,
      error: { status: 400, code: "6473", message: "Số tiền rút vượt quá số dư khả dụng của nguồn đã chọn" },
    });
    const response = await call();
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      code: "6473",
      message: "Số tiền rút vượt quá số dư khả dụng của nguồn đã chọn",
    });
  });
});
