import { describe, expect, it } from "vitest";
import {
  withdrawalBalanceSchema,
  withdrawalBatchCreateResponseSchema,
  withdrawalCreateBodySchema,
  withdrawalCutoffCreateBodySchema,
  withdrawalCutoffOtpBodySchema,
  withdrawalCutoffPreviewSchema,
  withdrawalFormSchema,
  withdrawalModeSchema,
  withdrawalOtpChallengeBodySchema,
  withdrawalPocketSchema,
  withdrawalPreviewSchema,
  withdrawalResponseSchema,
  withdrawalStatusGroupSchema,
  withdrawalStatusSchema,
} from "../withdrawal.schema";

const id = "33333333-3333-4333-8333-333333333333";
const merchantId = "22222222-2222-4222-8222-222222222222";
const bankAccountId = "44444444-4444-4444-8444-444444444444";
const response = {
  id,
  merchantId,
  requestType: "MANUAL",
  amount: 5_000_000,
  fee: 5_500,
  currency: "VND",
  bankCode: "VCB",
  bankAccountNumber: "******1789",
  bankAccountName: "CONG TY A",
  status: "PENDING",
  createdAt: "2026-01-13T09:30:00",
};

describe("withdrawal response schema", () => {
  it("reads awaitingManualPayout (SRS 2.6.29, 04/12) and defaults it to false for an older BE", () => {
    expect(withdrawalResponseSchema.parse({ ...response, status: "FUNDS_RESERVED", awaitingManualPayout: true }).awaitingManualPayout).toBe(true);
    expect(withdrawalResponseSchema.parse(response).awaitingManualPayout).toBe(false);
  });

  it("parses the portal record and keeps the account number BE already masked", () => {
    const parsed = withdrawalResponseSchema.parse(response);
    expect(parsed).toMatchObject({ id, merchantId, amount: 5_000_000, fee: 5_500, status: "PENDING" });
    expect(parsed.bankAccountMasked).toBe("******1789");
  });

  it("drops ledger and gateway fields even if BE sends them", () => {
    const parsed = withdrawalResponseSchema.parse({
      ...response,
      journalId: "66666666-6666-4666-8666-666666666666",
      idempotencyKey: "key-1",
      failureReason: "lỗi",
    });
    expect(parsed).not.toHaveProperty("journalId");
    expect(parsed).not.toHaveProperty("idempotencyKey");
    expect(parsed).not.toHaveProperty("failureReason");
  });

  it("accepts nullable and absent optional fields", () => {
    const parsed = withdrawalResponseSchema.parse({
      ...response,
      fee: null,
      transactionCode: null,
      reason: null,
    });
    expect(parsed.fee).toBeNull();
    expect(parsed.transactionCode).toBeNull();
  });

  it("rejects an unknown status, a non-UUID id and a fractional amount", () => {
    expect(withdrawalResponseSchema.safeParse({ ...response, status: "PAID" }).success).toBe(false);
    expect(withdrawalResponseSchema.safeParse({ ...response, id: "abc" }).success).toBe(false);
    expect(withdrawalResponseSchema.safeParse({ ...response, amount: 10.5 }).success).toBe(false);
  });

  it("still parses the retired RECONCILIATION_REQUIRED from an older BE (alias chuyển tiếp)", () => {
    expect(withdrawalResponseSchema.parse({ ...response, status: "RECONCILIATION_REQUIRED" }).status).toBe("RECONCILIATION_REQUIRED");
  });

  it("no longer accepts RECONCILIATION as a filter group", () => {
    expect(withdrawalStatusGroupSchema.safeParse("RECONCILIATION").success).toBe(false);
  });

  it("knows every status the BE enum can return", () => {
    for (const status of [
      "PENDING", "FUNDS_RESERVING", "FUNDS_RESERVED", "BANK_SUBMITTING", "BANK_ACCEPTED", "BANK_REJECTED",
      "RECONCILIATION_REQUIRED", "LEDGER_CAPTURING", "FUNDS_RELEASING", "APPROVED", "REJECTED", "PROCESSING",
      "COMPLETED", "FAILED",
    ]) {
      expect(withdrawalStatusSchema.safeParse(status).success).toBe(true);
    }
  });
});

describe("withdrawal form schema", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  const form = { subMerchantId, bankAccountId, amount: "250000", reason: "Rút doanh thu" };

  it("accepts a valid form and coerces the amount", () => {
    expect(withdrawalFormSchema.parse(form)).toEqual({ subMerchantId, bankAccountId, amount: 250000, reason: "Rút doanh thu" });
  });

  // SRS v2: mỗi Sub đúng 1 TK nên Sub là bắt buộc, còn id TK là tùy chọn (nếu gửi thì phải đúng UUID).
  it("requires the Sub and leaves the account optional", () => {
    expect(withdrawalFormSchema.safeParse({ ...form, subMerchantId: "" }).success).toBe(false);
    const { bankAccountId: _unused, ...withoutAccount } = form;
    void _unused;
    expect(withdrawalFormSchema.safeParse(withoutAccount).success).toBe(true);
  });

  it("blocks zero, empty, fractional and unsafe amounts", () => {
    for (const amount of ["0", "", "1.5", "99999999999999999999"]) {
      expect(withdrawalFormSchema.safeParse({ ...form, amount }).success).toBe(false);
    }
  });

  it("refuses a malformed account id and limits the reason to 500 characters", () => {
    expect(withdrawalFormSchema.safeParse({ ...form, bankAccountId: "x" }).success).toBe(false);
    expect(withdrawalFormSchema.safeParse({ ...form, reason: "a".repeat(501) }).success).toBe(false);
  });

  it("requires an idempotency key and the OTP answer on the create body", () => {
    const otp = { otpSessionId: "sess-1", otp: "123456" };
    expect(withdrawalCreateBodySchema.safeParse({ ...form, otp }).success).toBe(false);
    expect(withdrawalCreateBodySchema.safeParse({ ...form, otp, idempotencyKey: "k".repeat(101) }).success).toBe(false);
    expect(withdrawalCreateBodySchema.safeParse({ ...form, idempotencyKey: "key-1" }).success).toBe(false);
    expect(withdrawalCreateBodySchema.safeParse({ ...form, idempotencyKey: "key-1", otp: { ...otp, otp: "12" } }).success).toBe(false);
    expect(withdrawalCreateBodySchema.safeParse({ ...form, idempotencyKey: "key-1", otp }).success).toBe(true);
  });
});

describe("withdrawal balance schema", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  const balance = {
    subMerchantId, availableBalance: 100, heldBalance: 20, pendingSettlement: 30, readyAmount: 6_000_000,
    setoff: 1_000, fee: 5_500, netReceived: 5_993_500, zeroNet: false, minimumAmount: 10_000,
    maximumAmount: null, dailyLimitRemaining: 500_000_000, dailyCountRemaining: 4, asOf: "2026-10-26T03:00:00Z",
  };

  it("parses the per Sub balance with the ready amount, setoff, fee and net received", () => {
    expect(withdrawalBalanceSchema.parse(balance)).toMatchObject({ subMerchantId, readyAmount: 6_000_000, setoff: 1_000, fee: 5_500, netReceived: 5_993_500, zeroNet: false });
  });

  it("keeps a missing limit as null, including the daily count", () => {
    const { maximumAmount: _max, dailyCountRemaining: _count, ...partial } = balance;
    void _max; void _count;
    expect(withdrawalBalanceSchema.parse(partial)).toMatchObject({ maximumAmount: null, dailyCountRemaining: null });
  });

  it("reads the automatic settlement mode of the Sub, and treats a BE that does not send it as manual", () => {
    expect(withdrawalBalanceSchema.parse({ ...balance, automaticSettlement: true }).automaticSettlement).toBe(true);
    expect(withdrawalBalanceSchema.parse(balance).automaticSettlement).toBe(false);
  });

  it("refuses the old merchant shaped answer", () => {
    expect(withdrawalBalanceSchema.safeParse({ merchantId, availableBalance: 1, heldBalance: 0 }).success).toBe(false);
  });
});

describe("withdrawal OTP challenge body schema", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  it("needs the Sub and a whole amount of at least 1; the account is optional", () => {
    expect(withdrawalOtpChallengeBodySchema.safeParse({ subMerchantId, bankAccountId, amount: 6_000_000 }).success).toBe(true);
    expect(withdrawalOtpChallengeBodySchema.safeParse({ subMerchantId, amount: 6_000_000 }).success).toBe(true);
    expect(withdrawalOtpChallengeBodySchema.safeParse({ subMerchantId, bankAccountId, amount: 0 }).success).toBe(false);
    expect(withdrawalOtpChallengeBodySchema.safeParse({ subMerchantId, bankAccountId, amount: 1.5 }).success).toBe(false);
    expect(withdrawalOtpChallengeBodySchema.safeParse({ bankAccountId, amount: 10 }).success).toBe(false);
  });
});

describe("withdrawal create body confirmZeroNet", () => {
  it("is optional and must be a boolean", () => {
    const body = { subMerchantId: "11111111-1111-4111-8111-111111111111", bankAccountId, amount: 5, idempotencyKey: "k", otp: { otpSessionId: "s", otp: "123456" } };
    expect(withdrawalCreateBodySchema.safeParse(body).success).toBe(true);
    expect(withdrawalCreateBodySchema.safeParse({ ...body, confirmZeroNet: true }).success).toBe(true);
    expect(withdrawalCreateBodySchema.safeParse({ ...body, confirmZeroNet: "yes" }).success).toBe(false);
  });
});

// GĐ6 Task 6.10: hai ngăn tiền (WALLET / OTHER) của Sub.
describe("withdrawal pockets (GĐ6)", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  const view = (pocket: "WALLET" | "OTHER", extra: Record<string, unknown> = {}) => ({
    pocket, orderLabel: pocket === "WALLET" ? "Yêu cầu chi tiền" : "Lệnh rút", balanceLabel: pocket === "WALLET" ? "Số dư thu hộ ví" : "Số dư thu-chi hộ khác",
    available: 1_000, readyAmount: 900, withdrawableAmount: 800, setoff: 100, fee: 5_500, netReceived: 0, zeroNet: false,
    escrowShortfallBefore: null, escrowShortfallAfter: null, blocker: null, blockerMessage: null,
    disbursementReserved: null, overdraft: null, displayBalance: null, ...extra,
  });
  const balance = {
    subMerchantId, availableBalance: 100, heldBalance: 20, pendingSettlement: 30, readyAmount: 6_000_000,
    setoff: 1_000, fee: 5_500, netReceived: 5_993_500, zeroNet: false, minimumAmount: null,
    maximumAmount: null, dailyLimitRemaining: null, dailyCountRemaining: null, asOf: "2026-10-26T03:00:00Z",
  };

  it("balanceParsesPockets", () => {
    const parsed = withdrawalBalanceSchema.parse({
      ...balance, pocket: "OTHER",
      pockets: {
        WALLET: view("WALLET"),
        OTHER: view("OTHER", { disbursementReserved: 50, overdraft: 300, displayBalance: -200, blocker: "OVERDRAFT_OUTSTANDING", blockerMessage: "Đang bù dư nợ" }),
      },
    });
    expect(parsed.pocket).toBe("OTHER");
    expect(parsed.pockets.WALLET).toMatchObject({ orderLabel: "Yêu cầu chi tiền", withdrawableAmount: 800 });
    expect(parsed.pockets.OTHER).toMatchObject({ overdraft: 300, displayBalance: -200, blocker: "OVERDRAFT_OUTSTANDING", disbursementReserved: 50 });
    expect(parsed.pockets.WALLET?.overdraft).toBeNull();
  });

  it("balanceWithoutPocketsStillParses (BE cũ hoặc wallet-core chưa trả ngăn)", () => {
    expect(withdrawalBalanceSchema.parse(balance)).toMatchObject({ pocket: null, pockets: {} });
    expect(withdrawalBalanceSchema.parse({ ...balance, pocket: null, pockets: {} })).toMatchObject({ pocket: null, pockets: {} });
    expect(withdrawalBalanceSchema.parse({ ...balance, pockets: null }).pockets).toEqual({});
  });

  it("an unknown pocket key or value from a newer BE does not break the balance", () => {
    const parsed = withdrawalBalanceSchema.parse({ ...balance, pocket: "FUTURE", pockets: { FUTURE: view("OTHER"), OTHER: view("OTHER") } });
    expect(parsed.pocket).toBeNull();
    expect(Object.keys(parsed.pockets)).toEqual(["OTHER"]);
  });

  it("withdrawalParsesPocketAndLabel", () => {
    expect(withdrawalResponseSchema.parse({ ...response, pocket: "WALLET", pocketLabel: "Yêu cầu chi tiền" }))
      .toMatchObject({ pocket: "WALLET", pocketLabel: "Yêu cầu chi tiền" });
  });

  it("withdrawalParsesFundLines and a missing list reads as null", () => {
    const fund = { lotId: "aaaaaaaa-0000-4000-8000-000000000001", sourceType: "TOPUP", sourceTypeLabel: "Nạp chi hộ", sourceCode: "MTU1", postedAt: "2026-11-19T02:00:00Z", availableAtCreation: 900, included: 800 };
    const parsed = withdrawalResponseSchema.parse({ ...response, pocket: "OTHER", fundsTotal: 800, funds: [fund] });
    expect(parsed.fundsTotal).toBe(800);
    expect(parsed.funds).toEqual([fund]);
    expect(withdrawalResponseSchema.parse(response)).toMatchObject({ fundsTotal: null, funds: null });
  });

  it("balanceParsesFundsAmountOfThePocket (null on WALLET and on an older BE)", () => {
    const parsed = withdrawalBalanceSchema.parse({ ...balance, pockets: { WALLET: view("WALLET", { fundsAmount: null }), OTHER: view("OTHER", { fundsAmount: 300 }) } });
    expect(parsed.pockets.OTHER?.fundsAmount).toBe(300);
    expect(parsed.pockets.WALLET?.fundsAmount).toBeNull();
    expect(withdrawalBalanceSchema.parse({ ...balance, pockets: { OTHER: view("OTHER") } }).pockets.OTHER?.fundsAmount).toBeNull();
  });

  it("legacyWithdrawalWithoutPocketParses", () => {
    expect(withdrawalResponseSchema.parse(response)).toMatchObject({ pocket: null, pocketLabel: null });
    expect(withdrawalResponseSchema.parse({ ...response, pocket: null, pocketLabel: null })).toMatchObject({ pocket: null, pocketLabel: null });
  });

  it("the form, create body and OTP body carry the chosen pocket and refuse an unknown one", () => {
    const form = { subMerchantId, amount: 5 };
    expect(withdrawalFormSchema.parse({ ...form, pocket: "OTHER" }).pocket).toBe("OTHER");
    expect(withdrawalFormSchema.safeParse({ ...form, pocket: "X" }).success).toBe(false);
    expect(withdrawalOtpChallengeBodySchema.parse({ subMerchantId, amount: 5, pocket: "WALLET" }).pocket).toBe("WALLET");
    expect(withdrawalOtpChallengeBodySchema.safeParse({ subMerchantId, amount: 5, pocket: "X" }).success).toBe(false);
    expect(withdrawalPocketSchema.options).toEqual(["WALLET", "OTHER"]);
  });
});

describe("C1 + C2 withdrawal schemas", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  const otp = { otpSessionId: "s-1", otp: "123456" };
  const previewRaw = {
    cutoffDate: "2026-12-03",
    lineCount: 2,
    orderAmount: 2_000_000,
    setoff: 500_000,
    fee: 5_500,
    netReceived: 1_494_500,
    shortfallAfter: 0,
    setoffEnabled: true,
    zeroNet: false,
    pocket: "WALLET",
    withdrawCap: 2_500_000,
    fundsAmount: 0,
    fundCount: 0,
    withdrawalMode: "BY_AMOUNT",
    grossAmount: 2_000_000,
    feeAmount: 5_500,
    escrowSetoffAmount: 500_000,
    netPayoutAmount: 1_494_500,
    requiresZeroPayoutConfirmation: false,
    availableAmount: 2_500_000,
  };

  it("parse kết quả preview 1 lệnh (C1 + C2) và hỗ trợ fallback khi BE thiếu trường alias", () => {
    const parsed = withdrawalPreviewSchema.parse(previewRaw);
    expect(parsed).toMatchObject({
      withdrawalMode: "BY_AMOUNT",
      grossAmount: 2_000_000,
      feeAmount: 5_500,
      escrowSetoffAmount: 500_000,
      netPayoutAmount: 1_494_500,
      requiresZeroPayoutConfirmation: false,
      availableAmount: 2_500_000,
    });
    const minimal = withdrawalPreviewSchema.parse({
      lineCount: 1,
      orderAmount: 100_000,
      setoff: 94_500,
      fee: 5_500,
      netReceived: 0,
      zeroNet: true,
    });
    expect(minimal).toMatchObject({
      grossAmount: 100_000,
      feeAmount: 5_500,
      escrowSetoffAmount: 94_500,
      netPayoutAmount: 0,
      requiresZeroPayoutConfirmation: true,
    });
  });

  it("parse kết quả cutoff-preview kèm orders và skippedPockets", () => {
    const parsed = withdrawalCutoffPreviewSchema.parse({
      merchantId,
      subMerchantId,
      cutoffDate: "2026-12-03",
      totalOrderCount: 1,
      totalGrossAmount: 2_000_000,
      anyRequiresZeroPayoutConfirmation: false,
      orders: [previewRaw],
      skippedPockets: [{ pocket: "OTHER", pocketLabel: "Số dư thu-chi hộ khác", reasonCode: "NOTHING_READY", reasonMessage: "Không có khoản sẵn sàng" }],
    });
    expect(parsed.orders).toHaveLength(1);
    expect(parsed.skippedPockets[0]?.reasonMessage).toBe("Không có khoản sẵn sàng");
  });

  it("validate cutoff-otp và by-cutoff-date body yêu cầu ít nhất một nguồn > 0 và idempotencyKey <= 90", () => {
    expect(withdrawalModeSchema.options).toEqual(["BY_CUTOFF_DATE", "BY_AMOUNT"]);
    expect(withdrawalCutoffOtpBodySchema.safeParse({ subMerchantId, walletAmount: 100_000 }).success).toBe(true);
    expect(withdrawalCutoffOtpBodySchema.safeParse({ subMerchantId, walletAmount: 0, otherAmount: 0 }).success).toBe(false);
    expect(withdrawalCutoffCreateBodySchema.safeParse({ subMerchantId, otherAmount: 500_000, idempotencyKey: "k1", otp }).success).toBe(true);
    expect(withdrawalCutoffCreateBodySchema.safeParse({ subMerchantId, otherAmount: 500_000, idempotencyKey: "k".repeat(91), otp }).success).toBe(false);
  });

  it("parse batch response và các trường C2 mới trên MerchantWithdrawalPortalResponse", () => {
    const parsed = withdrawalBatchCreateResponseSchema.parse({
      cutoffDate: "2026-12-03",
      orderCount: 1,
      totalGrossAmount: 5_000_000,
      orders: [{ ...response, feeBaseAmount: 5_000_000, grossAmount: 5_000_000, feeAmount: 5_500, escrowSetoffAmount: 0, netPayoutAmount: 4_994_500, zeroNetConfirmed: false, withdrawalMode: "BY_CUTOFF_DATE" }],
    });
    expect(parsed.orders[0]).toMatchObject({ feeBaseAmount: 5_000_000, withdrawalMode: "BY_CUTOFF_DATE", netPayoutAmount: 4_994_500 });
  });
});
