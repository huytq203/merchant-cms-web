import { describe, expect, it } from "vitest";
import {
  cutoffOrderAmounts,
  isAwaitingApproval,
  orderTypeLabel,
  pocketSourceLabel,
  toReceivingAccount,
  toWithdrawalCreateRequest,
  toWithdrawalCutoffCreateRequest,
  withdrawalBreakdown,
  withdrawalTitle,
} from "../withdrawal-mapper";

const input = {
  subMerchantId: "11111111-1111-4111-8111-111111111111",
  bankAccountId: "44444444-4444-4444-8444-444444444444",
  amount: 250000,
  idempotencyKey: "key-1",
  otp: { otpSessionId: "sess-1", otp: "123456" },
};

describe("toWithdrawalCreateRequest", () => {
  it("keeps only the Sub, account id, amount, idempotency key and the OTP answer under the BE name sensitiveOtp", () => {
    const request = toWithdrawalCreateRequest(input);
    expect(request).toEqual({
      subMerchantId: input.subMerchantId,
      bankAccountId: input.bankAccountId,
      amount: 250000,
      idempotencyKey: "key-1",
      sensitiveOtp: { otpSessionId: "sess-1", otp: "123456" },
    });
    expect(request).not.toHaveProperty("otp");
  });

  it("sends confirmZeroNet only when the merchant accepted a zero net payout", () => {
    expect(toWithdrawalCreateRequest({ ...input, confirmZeroNet: true }).confirmZeroNet).toBe(true);
    expect(toWithdrawalCreateRequest({ ...input, confirmZeroNet: false })).not.toHaveProperty("confirmZeroNet");
    expect(toWithdrawalCreateRequest(input)).not.toHaveProperty("confirmZeroNet");
  });

  it("sends the reason only when it has content", () => {
    expect(toWithdrawalCreateRequest({ ...input, reason: "Rút doanh thu" }).reason).toBe("Rút doanh thu");
    expect(toWithdrawalCreateRequest({ ...input, reason: "" })).not.toHaveProperty("reason");
  });
});

describe("toWithdrawalCreateRequest without an account id", () => {
  // SRS v2: bankAccountId tùy chọn, BE lấy TK đang gán cho Sub.
  it("sends the Sub alone when no account id is known", () => {
    const { bankAccountId: _unused, ...withoutAccount } = input;
    void _unused;
    expect(toWithdrawalCreateRequest(withoutAccount)).not.toHaveProperty("bankAccountId");
    expect(toWithdrawalCreateRequest(withoutAccount)).toMatchObject({ subMerchantId: input.subMerchantId });
  });
});

describe("toReceivingAccount", () => {
  it("keeps what the form shows: bank, BE-masked number, holder and status", () => {
    const account = {
      id: "a", version: 1, merchantId: "m", bankCode: "VCB", accountNumber: "******1789", accountName: "CONG TY A",
      isDefault: false, accountStatus: "LOCKED" as const, assignedSubMerchants: [],
    };
    expect(toReceivingAccount(account)).toEqual({
      id: "a", bankCode: "VCB", accountNumberMasked: "******1789", accountName: "CONG TY A", accountStatus: "LOCKED",
    });
  });
});

describe("withdrawal status helpers", () => {
  it("treats only PENDING as awaiting approval", () => {
    expect(isAwaitingApproval("PENDING")).toBe(true);
    expect(isAwaitingApproval("APPROVED")).toBe(false);
    expect(isAwaitingApproval("COMPLETED")).toBe(false);
  });

});

describe("withdrawalBreakdown", () => {
  const sub = { amount: 1_568_000, setoffAmount: 1_000_000, fee: 5_680, netReceived: 562_320, payoutFeeMode: "DEDUCT" as const };

  it("takes the setoff and the fee out of a Sub request (FM26I4MEO): no fee on top, no wallet total", () => {
    expect(withdrawalBreakdown(sub)).toEqual({ setoff: 1_000_000, fee: 5_680, net: 562_320, totalDebit: null });
  });

  it("works the net out when the BE does not send it", () => {
    expect(withdrawalBreakdown({ ...sub, netReceived: null }).net).toBe(562_320);
    expect(withdrawalBreakdown({ ...sub, netReceived: null, fee: null }).net).toBeNull();
  });

  it("keeps the fee on top for an old ADD_ON request, whose wallet was charged amount plus fee", () => {
    expect(withdrawalBreakdown({ amount: 5_000_000, setoffAmount: 0, fee: 5_500, netReceived: null, payoutFeeMode: "ADD_ON" }))
      .toEqual({ setoff: 0, fee: 5_500, net: 5_000_000, totalDebit: 5_005_500 });
  });
});

describe("withdrawalTitle", () => {
  it("uses the code when issued and the bank with a masked number otherwise", () => {
    const base = { bankCode: "VCB", bankAccountMasked: "xxxx1789" };
    expect(withdrawalTitle({ ...base, transactionCode: "WD2601" })).toBe("WD2601");
    expect(withdrawalTitle({ ...base, transactionCode: null })).toBe("Vietcombank xxxx1789");
  });
});

// GĐ6 Task 6.11: tên gọi nguồn tiền / loại lệnh.
describe("pocket labels (GĐ6)", () => {
  it("pocketLabelLegacyShowsDash: an old request has no pocket, so the order type is a dash", () => {
    expect(orderTypeLabel({ pocket: null, pocketLabel: null })).toBe("—");
    expect(orderTypeLabel({ pocket: null, pocketLabel: "   " })).toBe("—");
    expect(orderTypeLabel({ pocket: "WALLET", pocketLabel: "Yêu cầu chi tiền" })).toBe("Yêu cầu chi tiền");
  });

  it("falls back to the name FE knows when BE sent a pocket without its label", () => {
    expect(orderTypeLabel({ pocket: "WALLET", pocketLabel: null })).toBe("Yêu cầu chi tiền");
    expect(orderTypeLabel({ pocket: "OTHER", pocketLabel: null })).toBe("Lệnh rút");
  });

  it("names the source of the money by pocket, and a dash when there is none", () => {
    expect(pocketSourceLabel("WALLET")).toBe("Số dư thu hộ ví");
    expect(pocketSourceLabel("OTHER")).toBe("Số dư thu-chi hộ khác");
    expect(pocketSourceLabel(null)).toBe("—");
  });
});

describe("C1 mappers (withdrawalMode & cutoff batch)", () => {
  it("chuyển tiếp withdrawalMode và cutoffDate trong toWithdrawalCreateRequest khi có", () => {
    expect(toWithdrawalCreateRequest({ ...input, withdrawalMode: "BY_AMOUNT", pocket: "WALLET" })).toMatchObject({
      withdrawalMode: "BY_AMOUNT",
      pocket: "WALLET",
      amount: 250_000,
    });
    expect(toWithdrawalCreateRequest({ ...input, withdrawalMode: "BY_CUTOFF_DATE", cutoffDate: "2026-12-03" })).toMatchObject({
      withdrawalMode: "BY_CUTOFF_DATE",
      cutoffDate: "2026-12-03",
    });
  });

  it("toWithdrawalCutoffCreateRequest đổi otp thành sensitiveOtp và chỉ gửi trường có giá trị", () => {
    const mapped = toWithdrawalCutoffCreateRequest({
      subMerchantId: input.subMerchantId,
      bankAccountId: input.bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
      reason: "Rút cuối ngày",
      idempotencyKey: "cutoff-1",
      otp: input.otp,
      confirmZeroNet: true,
    });
    expect(mapped).toEqual({
      subMerchantId: input.subMerchantId,
      bankAccountId: input.bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
      reason: "Rút cuối ngày",
      idempotencyKey: "cutoff-1",
      sensitiveOtp: input.otp,
      confirmZeroNet: true,
    });
    expect(mapped).not.toHaveProperty("otp");
  });

  it("cutoffOrderAmounts trích walletAmount và otherAmount > 0 từ danh sách lệnh xem trước", () => {
    expect(cutoffOrderAmounts([
      { pocket: "WALLET", grossAmount: 2_000_000 },
      { pocket: "OTHER", grossAmount: 1_500_000 },
    ])).toEqual({ walletAmount: 2_000_000, otherAmount: 1_500_000 });
    expect(cutoffOrderAmounts([{ pocket: "OTHER", grossAmount: 500_000 }])).toEqual({ otherAmount: 500_000 });
  });
});
