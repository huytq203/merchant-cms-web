import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getBankAccount, requestBankDeleteOtp } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getBankAccount: vi.fn(),
  requestBankDeleteOtp: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/bank-accounts/bank-account.service", () => ({ getBankAccount, requestBankDeleteOtp }));
import { POST } from "../route";

const merchantId = "11111111-1111-4111-8111-111111111111";
const id = "55555555-5555-4555-8555-555555555555";
const challenge = { otpSessionId: "session-1", maskedRecipient: "0912•••678", expiresInSeconds: 300, canResendAfterSeconds: 60 };
const request = () => new Request(`http://localhost/api/v1/admin/bank-accounts/${id}/delete/otp-challenge`, { method: "POST" });
const context = (value = id) => ({ params: Promise.resolve({ id: value }) });

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({ merchantIds: [merchantId], subMerchantIds: [], permissions: ["MANAGE_BANK_ACCOUNT"] });
  getBankAccount.mockResolvedValue({ success: true, data: { id, merchantId } });
  requestBankDeleteOtp.mockResolvedValue({ success: true, data: challenge });
});

// B5 (QT-07): xin OTP xoá TK ở endpoint riêng của TK; chỉ TK thuộc Master của phiên, cần quyền quản lý TK.
describe("bank account delete otp challenge route", () => {
  it("is refused without permission", async () => {
    getServerSession.mockResolvedValue({ merchantIds: [merchantId], subMerchantIds: [], permissions: [] });
    expect((await POST(request(), context())).status).toBe(403);
    expect(requestBankDeleteOtp).not.toHaveBeenCalled();
  });

  it("answers 404 for an id that is not a UUID", async () => {
    expect((await POST(request(), context("not-a-uuid"))).status).toBe(404);
    expect(requestBankDeleteOtp).not.toHaveBeenCalled();
  });

  it("hides an account of another Master", async () => {
    getBankAccount.mockResolvedValue({ success: true, data: { id, merchantId: "22222222-2222-4222-8222-222222222222" } });
    expect((await POST(request(), context())).status).toBe(404);
    expect(requestBankDeleteOtp).not.toHaveBeenCalled();
  });

  it("requests the delete challenge of the owned account", async () => {
    const response = await POST(request(), context());
    expect(response.status).toBe(200);
    expect(requestBankDeleteOtp).toHaveBeenCalledWith(id);
    expect(await response.json()).toEqual(challenge);
  });
});
