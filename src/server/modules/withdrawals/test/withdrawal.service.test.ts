import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mswServer } from "@/test/msw";
import {
  createWithdrawal,
  createWithdrawalsByCutoffDate,
  getWithdrawal,
  getWithdrawalBalance,
  getWithdrawalCutoffPreview,
  getWithdrawalPreview,
  listWithdrawals,
  requestWithdrawalCutoffOtp,
  requestWithdrawalOtp,
} from "../withdrawal.service";

const base = "https://merchant.test";
const path = `${base}/api/v1/merchant/withdrawal-requests`;
const merchantId = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const record = {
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
  transactionCode: "WD2601",
  createdAt: "2026-01-13T09:30:00",
};
const envelope = (data: unknown) => ({ success: true, data });
const page = (content: unknown[], totalElements = content.length) => ({
  content,
  totalElements,
  totalPages: 1,
  number: 0,
  size: 10,
});

vi.mock("@/lib/auth/session-cookies", () => ({ readAccessToken: async () => null }));

beforeEach(() => {
  vi.stubEnv("MERCHANT_BASE_URL", base);
  vi.stubEnv("IDENTITY_BASE_URL", "https://identity.test");
});

describe("withdrawal service list", () => {
  it("sends the page and keeps the account number BE already masked", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(path, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(page([record], 17)));
    }));
    const result = await listWithdrawals({ page: 2, pageSize: 10 });
    expect(result).toMatchObject({ success: true, data: { total: 17 } });
    if (!result.success) return;
    expect(result.data.rows[0]).toMatchObject({ id, bankAccountMasked: "******1789" });
    expect(JSON.stringify(result.data)).not.toContain("*********");
    expect(Object.fromEntries(query!)).toEqual({ page: "2", size: "10" });
  });

  it("sends the code, the days and every status of the chosen stage", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(path, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(page([])));
    }));
    await listWithdrawals({
      page: 1, pageSize: 10, transactionCode: "WD1", statusGroup: "REJECTED",
      createdFrom: "2026-01-01", createdTo: "2026-01-31",
    });
    expect(Object.fromEntries(query!)).toEqual({
      page: "1", size: "10", transactionCode: "WD1", status: "REJECTED,BANK_REJECTED,FAILED",
      createdFrom: "2026-01-01", createdTo: "2026-01-31",
    });
  });

  it("sends the Sub list as one comma-joined subMerchantIds param", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(path, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(page([])));
    }));
    await listWithdrawals({ page: 1, pageSize: 10, subMerchantIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"] });
    expect(query?.get("subMerchantIds")).toBe("11111111-1111-4111-8111-111111111111,22222222-2222-4222-8222-222222222222");
  });

  it("does not drop rows by merchant because BE already scopes the list by session", async () => {
    const other = { ...record, id: "77777777-7777-4777-8777-777777777777", merchantId: "55555555-5555-4555-8555-555555555555" };
    mswServer.use(http.get(path, () => HttpResponse.json(envelope(page([record, other])))));
    const result = await listWithdrawals({ page: 1, pageSize: 10 });
    expect(result).toMatchObject({ success: true });
    if (result.success) expect(result.data.rows).toHaveLength(2);
  });

  it("maps an empty Page", async () => {
    mswServer.use(http.get(path, () => HttpResponse.json(envelope(page([], 0)))));
    expect(await listWithdrawals({ page: 1, pageSize: 10 })).toEqual({
      success: true,
      data: { rows: [], total: 0 },
    });
  });

  it("preserves 403 and rejects a malformed response", async () => {
    mswServer.use(http.get(path, () => HttpResponse.json({ success: false, message: "Cấm truy cập" }, { status: 403 })));
    expect(await listWithdrawals({ page: 1, pageSize: 10 })).toMatchObject({
      success: false,
      error: { status: 403 },
    });
    mswServer.use(http.get(`${path}/${id}`, () => HttpResponse.json(envelope({ id, status: "PAID" }))));
    expect(await getWithdrawal(id)).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } });
  });
});

describe("withdrawal service detail and create", () => {
  it("encodes the id in the detail path", async () => {
    let requested = "";
    mswServer.use(http.get(`${path}/*`, ({ request }) => {
      requested = new URL(request.url).pathname;
      return HttpResponse.json(envelope(record));
    }));
    await getWithdrawal("a/b");
    expect(requested).toBe("/api/v1/merchant/withdrawal-requests/a%2Fb");
  });

  it("posts exactly the BE fields, with the code under sensitiveOtp and nothing about the merchant or the account number", async () => {
    let body: unknown;
    mswServer.use(http.post(path, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(record));
    }));
    const input = { subMerchantId: "11111111-1111-4111-8111-111111111111", bankAccountId: "44444444-4444-4444-8444-444444444444", amount: 5_000_000, reason: "Rút", idempotencyKey: "key-1", otp: { otpSessionId: "sess-1", otp: "123456" } };
    expect(await createWithdrawal(input)).toMatchObject({ success: true });
    expect(body).toEqual({
      subMerchantId: input.subMerchantId, bankAccountId: input.bankAccountId, amount: 5_000_000, idempotencyKey: "key-1", reason: "Rút",
      sensitiveOtp: { otpSessionId: "sess-1", otp: "123456" },
    });
  });

  it("sends confirmZeroNet only after the merchant accepted it", async () => {
    const bodies: Record<string, unknown>[] = [];
    mswServer.use(http.post(path, async ({ request }) => {
      bodies.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json(envelope(record));
    }));
    const input = { subMerchantId: "11111111-1111-4111-8111-111111111111", bankAccountId: "44444444-4444-4444-8444-444444444444", amount: 9, idempotencyKey: "key-3", otp: { otpSessionId: "sess-1", otp: "123456" } };
    await createWithdrawal(input);
    await createWithdrawal({ ...input, confirmZeroNet: true });
    expect(bodies[0]).not.toHaveProperty("confirmZeroNet");
    expect(bodies[1]).toMatchObject({ confirmZeroNet: true });
  });

  it("leaves the reason out when there is none", async () => {
    let body: unknown;
    mswServer.use(http.post(path, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(record));
    }));
    await createWithdrawal({ subMerchantId: "11111111-1111-4111-8111-111111111111", bankAccountId: "44444444-4444-4444-8444-444444444444", amount: 9, idempotencyKey: "key-2", otp: { otpSessionId: "sess-1", otp: "123456" } });
    expect(Object.keys(body as object).sort()).toEqual(["amount", "bankAccountId", "idempotencyKey", "sensitiveOtp", "subMerchantId"]);
  });

  it("keeps the BE error when the amount exceeds the balance", async () => {
    mswServer.use(http.post(path, () => HttpResponse.json(
      { success: false, message: "Số dư không đủ", errorCode: "BUSINESS_ERROR" },
      { status: 400 },
    )));
    const input = { subMerchantId: "11111111-1111-4111-8111-111111111111", bankAccountId: "44444444-4444-4444-8444-444444444444", amount: 9, idempotencyKey: "key-1", otp: { otpSessionId: "sess-1", otp: "123456" } };
    expect(await createWithdrawal(input)).toMatchObject({
      success: false,
      error: { status: 400, message: "Số dư không đủ" },
    });
  });
});

describe("withdrawal balance and OTP", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  const bankAccountId = "44444444-4444-4444-8444-444444444444";
  const balance = {
    subMerchantId, availableBalance: 128_450_000, heldBalance: 200_000, pendingSettlement: 300_000, readyAmount: 6_000_000,
    setoff: 1_000, fee: 5_500, netReceived: 5_993_500, zeroNet: false, dailyLimitRemaining: 500_000_000,
    dailyCountRemaining: null, asOf: "2026-10-26T03:00:00Z",
  };

  it("asks for the balance of the Sub, never of the merchant, and keeps a missing limit as null", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(`${path}/balance`, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(balance));
    }));
    const result = await getWithdrawalBalance(subMerchantId);
    expect(Object.fromEntries(query!)).toEqual({ subMerchantId });
    expect(result).toMatchObject({
      success: true,
      data: { subMerchantId, readyAmount: 6_000_000, netReceived: 5_993_500, minimumAmount: null, maximumAmount: null, dailyCountRemaining: null },
    });
  });

  it("rejects a balance that is not a number or still has the old merchant shape", async () => {
    mswServer.use(http.get(`${path}/balance`, () => HttpResponse.json(envelope({ ...balance, availableBalance: "x" }))));
    expect(await getWithdrawalBalance(subMerchantId)).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } });
    mswServer.use(http.get(`${path}/balance`, () => HttpResponse.json(envelope({ merchantId, availableBalance: 1, heldBalance: 0 }))));
    expect(await getWithdrawalBalance(subMerchantId)).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } });
  });

  it("posts the account and amount the code is tied to, and nothing else", async () => {
    let body: unknown;
    mswServer.use(http.post(`${path}/otp-challenge`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ otpSessionId: "s", maskedRecipient: "a***@b.vn", expiresInSeconds: 300, canResendAfterSeconds: 60 }));
    }));
    expect(await requestWithdrawalOtp({ subMerchantId, bankAccountId, amount: 6_000_000 })).toMatchObject({ success: true, data: { otpSessionId: "s" } });
    expect(body).toEqual({ subMerchantId, bankAccountId, amount: 6_000_000 });
  });
});

// GĐ6 Task 6.10: nguồn tiền (ngăn) đi cùng mọi lời gọi BE của luồng rút.
describe("withdrawal service pockets (GĐ6)", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  const balance = {
    subMerchantId, availableBalance: 1, heldBalance: 0, pendingSettlement: 0, readyAmount: 1, setoff: 0, fee: 0, netReceived: 1,
    zeroNet: false, dailyLimitRemaining: null, dailyCountRemaining: null, asOf: "2026-10-26T03:00:00Z",
  };

  it("createSendsPocket", async () => {
    let body: Record<string, unknown> = {};
    mswServer.use(http.post(path, async ({ request }) => {
      body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(envelope({ ...record, pocket: "OTHER", pocketLabel: "Lệnh rút" }));
    }));
    const result = await createWithdrawal({ subMerchantId, amount: 9, pocket: "OTHER", idempotencyKey: "k", otp: { otpSessionId: "s", otp: "123456" } });
    expect(body.pocket).toBe("OTHER");
    expect(result).toMatchObject({ success: true, data: { pocket: "OTHER", pocketLabel: "Lệnh rút" } });
  });

  it("otpChallengeSendsPocket", async () => {
    let body: unknown;
    mswServer.use(http.post(`${path}/otp-challenge`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ otpSessionId: "s", maskedRecipient: "a***@b.vn", expiresInSeconds: 300, canResendAfterSeconds: 60 }));
    }));
    await requestWithdrawalOtp({ subMerchantId, amount: 6_000_000, pocket: "WALLET" });
    expect(body).toEqual({ subMerchantId, amount: 6_000_000, pocket: "WALLET" });
  });

  it("balancePassesPocketQuery", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(`${path}/balance`, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(balance));
    }));
    await getWithdrawalBalance(subMerchantId, undefined, "OTHER");
    expect(Object.fromEntries(query!)).toEqual({ subMerchantId, pocket: "OTHER" });
    await getWithdrawalBalance(subMerchantId, "44444444-4444-4444-8444-444444444444", "WALLET");
    expect(Object.fromEntries(query!)).toEqual({ subMerchantId, bankAccountId: "44444444-4444-4444-8444-444444444444", pocket: "WALLET" });
  });

  it("listPassesPocketFilter", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(path, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(page([record])));
    }));
    await listWithdrawals({ page: 1, pageSize: 10, pocket: "WALLET" });
    expect(query!.get("pocket")).toBe("WALLET");
    await listWithdrawals({ page: 1, pageSize: 10 });
    expect(query!.has("pocket")).toBe(false);
  });
});

// C1 + C2: preview 1 lệnh, cutoff-preview tách 0–2 nguồn, cutoff-otp-challenge và by-cutoff-date.
describe("withdrawal service C1/C2 endpoints", () => {
  const subMerchantId = "11111111-1111-4111-8111-111111111111";
  const bankAccountId = "44444444-4444-4444-8444-444444444444";
  const previewDto = {
    cutoffDate: "2026-12-03",
    lineCount: 2,
    orderAmount: 1_000_000,
    setoff: 200_000,
    fee: 5_500,
    netReceived: 794_500,
    shortfallAfter: 0,
    setoffEnabled: true,
    zeroNet: false,
    pocket: "WALLET",
    withdrawCap: 3_000_000,
    fundsAmount: 0,
    fundCount: 0,
    withdrawalMode: "BY_AMOUNT",
    grossAmount: 1_000_000,
    feeAmount: 5_500,
    escrowSetoffAmount: 200_000,
    netPayoutAmount: 794_500,
    requiresZeroPayoutConfirmation: false,
    availableAmount: 3_000_000,
  };

  it("getWithdrawalPreview chuyển tiếp đúng query params và parse đầy đủ trường C2", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(`${path}/preview`, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(previewDto));
    }));
    const result = await getWithdrawalPreview({
      subMerchantId,
      withdrawalMode: "BY_AMOUNT",
      amount: 1_000_000,
      pocket: "WALLET",
      bankAccountId,
    });
    expect(Object.fromEntries(query!)).toEqual({
      subMerchantId,
      withdrawalMode: "BY_AMOUNT",
      amount: "1000000",
      pocket: "WALLET",
      bankAccountId,
    });
    expect(result).toMatchObject({
      success: true,
      data: {
        grossAmount: 1_000_000,
        feeAmount: 5_500,
        escrowSetoffAmount: 200_000,
        netPayoutAmount: 794_500,
        requiresZeroPayoutConfirmation: false,
        availableAmount: 3_000_000,
      },
    });
  });

  it("getWithdrawalCutoffPreview parse danh sách lệnh tách nguồn kèm skippedPockets", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(`${path}/cutoff-preview`, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope({
        merchantId,
        subMerchantId,
        cutoffDate: "2026-12-03",
        totalOrderCount: 1,
        totalGrossAmount: 1_000_000,
        anyRequiresZeroPayoutConfirmation: true,
        orders: [{ ...previewDto, withdrawalMode: "BY_CUTOFF_DATE", netReceived: 0, netPayoutAmount: 0, zeroNet: true, requiresZeroPayoutConfirmation: true }],
        skippedPockets: [{ pocket: "OTHER", pocketLabel: "Số dư thu-chi hộ khác", reasonCode: "NOTHING_READY", reasonMessage: "Không có khoản sẵn sàng rút" }],
      }));
    }));
    const result = await getWithdrawalCutoffPreview({ subMerchantId, cutoffDate: "2026-12-03", bankAccountId });
    expect(Object.fromEntries(query!)).toEqual({ subMerchantId, cutoffDate: "2026-12-03", bankAccountId });
    expect(result).toMatchObject({
      success: true,
      data: {
        totalOrderCount: 1,
        anyRequiresZeroPayoutConfirmation: true,
        skippedPockets: [{ pocket: "OTHER", reasonMessage: "Không có khoản sẵn sàng rút" }],
      },
    });
  });

  it("requestWithdrawalCutoffOtp gửi đúng body lên /cutoff-otp-challenge", async () => {
    let body: unknown;
    mswServer.use(http.post(`${path}/cutoff-otp-challenge`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ otpSessionId: "s-cut", maskedRecipient: "a***@b.vn", expiresInSeconds: 300, canResendAfterSeconds: 60 }));
    }));
    const result = await requestWithdrawalCutoffOtp({
      subMerchantId,
      bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
    });
    expect(result).toMatchObject({ success: true, data: { otpSessionId: "s-cut" } });
    expect(body).toEqual({
      subMerchantId,
      bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
    });
  });

  it("createWithdrawalsByCutoffDate gửi sensitiveOtp + confirmZeroNet lên /by-cutoff-date và parse batch 2 lệnh", async () => {
    let body: unknown;
    mswServer.use(http.post(`${path}/by-cutoff-date`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({
        cutoffDate: "2026-12-03",
        orderCount: 2,
        totalGrossAmount: 3_500_000,
        orders: [
          { ...record, pocket: "WALLET", pocketLabel: "Yêu cầu chi tiền", amount: 2_000_000, feeBaseAmount: 2_000_000, withdrawalMode: "BY_CUTOFF_DATE" },
          { ...record, id: "77777777-7777-4777-8777-777777777777", pocket: "OTHER", pocketLabel: "Lệnh rút", amount: 1_500_000, withdrawalMode: "BY_CUTOFF_DATE" },
        ],
      }), { status: 201 });
    }));
    const result = await createWithdrawalsByCutoffDate({
      subMerchantId,
      bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
      reason: "Rút cuối ngày",
      idempotencyKey: "cutoff-k1",
      confirmZeroNet: true,
      otp: { otpSessionId: "s-cut", otp: "654321" },
    });
    expect(body).toEqual({
      subMerchantId,
      bankAccountId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
      reason: "Rút cuối ngày",
      idempotencyKey: "cutoff-k1",
      confirmZeroNet: true,
      sensitiveOtp: { otpSessionId: "s-cut", otp: "654321" },
    });
    expect(result).toMatchObject({ success: true, data: { orderCount: 2, totalGrossAmount: 3_500_000 } });
    if (result.success) {
      expect(result.data.orders).toHaveLength(2);
      expect(result.data.orders[0]?.feeBaseAmount).toBe(2_000_000);
    }
  });

  it("createWithdrawal chuyển tiếp withdrawalMode=BY_AMOUNT khi rút theo số tiền", async () => {
    let body: unknown;
    mswServer.use(http.post(path, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ ...record, withdrawalMode: "BY_AMOUNT", feeBaseAmount: 1_000_000 }));
    }));
    const result = await createWithdrawal({
      subMerchantId,
      bankAccountId,
      pocket: "WALLET",
      withdrawalMode: "BY_AMOUNT",
      amount: 1_000_000,
      idempotencyKey: "k-amt",
      otp: { otpSessionId: "s", otp: "123456" },
    });
    expect(body).toMatchObject({ withdrawalMode: "BY_AMOUNT", pocket: "WALLET", amount: 1_000_000 });
    expect(result).toMatchObject({ success: true, data: { withdrawalMode: "BY_AMOUNT", feeBaseAmount: 1_000_000 } });
  });
});
