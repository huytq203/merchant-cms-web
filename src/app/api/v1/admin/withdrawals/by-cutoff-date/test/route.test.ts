import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, createWithdrawalsByCutoffDate } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  createWithdrawalsByCutoffDate: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/withdrawals/withdrawal.service", () => ({ createWithdrawalsByCutoffDate }));
import { POST } from "../route";

const merchantId = "22222222-2222-4222-8222-222222222222";
const subMerchantId = "11111111-1111-4111-8111-111111111111";
const foreignSubId = "99999999-9999-4999-8999-999999999999";
const bankAccountId = "44444444-4444-4444-8444-444444444444";
const otp = { otpSessionId: "sess-1", otp: "123456" };
const validBody = {
  subMerchantId,
  bankAccountId,
  cutoffDate: "2026-12-03",
  walletAmount: 2_000_000,
  otherAmount: 1_500_000,
  idempotencyKey: "cutoff-key-1",
  otp,
};
const session = (permissions: string[], subMerchantIds = [subMerchantId]) => ({ merchantIds: [merchantId], subMerchantIds, permissions });
const call = (body: unknown = validBody) =>
  POST(new Request("http://localhost/api/v1/admin/withdrawals/by-cutoff-date", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue(session(["CREATE_WITHDRAWAL"]));
  createWithdrawalsByCutoffDate.mockResolvedValue({
    success: true,
    data: { cutoffDate: "2026-12-03", orderCount: 2, totalGrossAmount: 3_500_000, orders: [] },
  });
});

describe("withdrawal by-cutoff-date route (C1)", () => {
  it("yêu cầu quyền CREATE_WITHDRAWAL và Sub trong phạm vi phiên", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    getServerSession.mockResolvedValue(session(["VIEW_WITHDRAWAL"]));
    expect((await call()).status).toBe(403);
    getServerSession.mockResolvedValue(session(["CREATE_WITHDRAWAL"]));
    expect((await call({ ...validBody, subMerchantId: foreignSubId })).status).toBe(403);
    expect(createWithdrawalsByCutoffDate).not.toHaveBeenCalled();
  });

  it("trả 201 Created và chuyển tiếp đúng contract kèm confirmZeroNet", async () => {
    const res = await call({ ...validBody, confirmZeroNet: true, reason: "Rút cuối ngày", merchantId: "ignored" });
    expect(res.status).toBe(201);
    expect(createWithdrawalsByCutoffDate).toHaveBeenCalledWith({
      ...validBody,
      confirmZeroNet: true,
      reason: "Rút cuối ngày",
    });
  });

  it("từ chối 400 cho idempotencyKey > 90 ký tự, thiếu OTP hoặc cả hai số tiền nguồn bằng 0", async () => {
    for (const invalid of [
      null,
      { ...validBody, idempotencyKey: "k".repeat(91) },
      { ...validBody, walletAmount: 0, otherAmount: 0 },
      { ...validBody, otp: { otpSessionId: "sess-1", otp: "12" } },
    ]) {
      expect((await call(invalid)).status).toBe(400);
    }
    expect(createWithdrawalsByCutoffDate).not.toHaveBeenCalled();
  });

  it("giữ nguyên mã 409 MERCHANT_WITHDRAWAL_ZERO_NET_CONFIRMATION để UI hiện hộp xác nhận riêng", async () => {
    createWithdrawalsByCutoffDate.mockResolvedValue({
      success: false,
      error: { status: 409, code: "MERCHANT_WITHDRAWAL_ZERO_NET_CONFIRMATION", message: "Có lệnh thực nhận bằng 0, cần xác nhận" },
    });
    const response = await call();
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: "MERCHANT_WITHDRAWAL_ZERO_NET_CONFIRMATION",
      message: "Có lệnh thực nhận bằng 0, cần xác nhận",
    });
  });
});
