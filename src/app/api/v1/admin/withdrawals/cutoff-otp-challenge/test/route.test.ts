import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, requestWithdrawalCutoffOtp } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  requestWithdrawalCutoffOtp: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/withdrawals/withdrawal.service", () => ({ requestWithdrawalCutoffOtp }));
import { POST } from "../route";

const merchantId = "22222222-2222-4222-8222-222222222222";
const subMerchantId = "11111111-1111-4111-8111-111111111111";
const foreignSubId = "99999999-9999-4999-8999-999999999999";
const bankAccountId = "44444444-4444-4444-8444-444444444444";
const session = (permissions: string[], subMerchantIds = [subMerchantId]) => ({ merchantIds: [merchantId], subMerchantIds, permissions });
const call = (body: unknown = { subMerchantId, bankAccountId, cutoffDate: "2026-12-03", walletAmount: 2_000_000, otherAmount: 1_500_000 }) =>
  POST(new Request("http://localhost/api/v1/admin/withdrawals/cutoff-otp-challenge", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue(session(["CREATE_WITHDRAWAL"]));
  requestWithdrawalCutoffOtp.mockResolvedValue({
    success: true,
    data: { otpSessionId: "s-cutoff", maskedRecipient: "a***@b.vn", expiresInSeconds: 300, canResendAfterSeconds: 60 },
  });
});

describe("withdrawal cutoff-otp-challenge route (C1)", () => {
  it("yêu cầu quyền CREATE_WITHDRAWAL và Sub trong phạm vi phiên", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    getServerSession.mockResolvedValue(session(["VIEW_WITHDRAWAL"]));
    expect((await call()).status).toBe(403);
    getServerSession.mockResolvedValue(session(["CREATE_WITHDRAWAL"]));
    expect((await call({ subMerchantId: foreignSubId, walletAmount: 100_000 })).status).toBe(403);
    expect(requestWithdrawalCutoffOtp).not.toHaveBeenCalled();
  });

  it("chuyển tiếp đúng contract phát 1 OTP cho 1–2 nguồn và bỏ field thừa", async () => {
    const res = await call({
      subMerchantId,
      bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
      merchantId: "ignored",
    });
    expect(res.status).toBe(200);
    expect(requestWithdrawalCutoffOtp).toHaveBeenCalledWith({
      subMerchantId,
      bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
    });
  });

  it("từ chối 400 khi thiếu cả hai số tiền nguồn hoặc số âm / số lẻ", async () => {
    for (const invalid of [
      null,
      { subMerchantId },
      { subMerchantId, walletAmount: 0, otherAmount: 0 },
      { subMerchantId, walletAmount: -1 },
      { subMerchantId, walletAmount: 1.5 },
      { subMerchantId, cutoffDate: "bad", walletAmount: 100 },
    ]) {
      expect((await call(invalid)).status).toBe(400);
    }
    expect(requestWithdrawalCutoffOtp).not.toHaveBeenCalled();
  });
});
