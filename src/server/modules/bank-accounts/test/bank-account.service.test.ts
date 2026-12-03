import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mswServer } from "@/test/msw";
import {
  createBankAccount,
  deleteBankAccount,
  getBankAccount,
  listBankAccounts,
  requestBankDeleteOtp,
  requestSensitiveOtp,
  setDefaultBankAccount,
  updateBankAccount,
} from "../bank-account.service";

vi.mock("@/lib/auth/session-cookies", () => ({ readAccessToken: async () => null }));

const base = "https://merchant.test";
const portalUrl = `${base}/api/v1/merchant/bank-accounts`;
const accountsUrl = portalUrl;
const otpUrl = `${base}/api/v1/merchant/sensitive-operations/otp-challenge`;
const id = "11111111-1111-4111-8111-111111111111";
const merchantId = "22222222-2222-4222-8222-222222222222";
const account = {
  id,
  version: 3,
  merchantId,
  bankCode: "VCB",
  accountNumber: "1234567890",
  accountName: "CONG TY A",
  accountStatus: "VERIFIED",
  assignedSubMerchants: [{ id: "44444444-4444-4444-8444-444444444444", code: "SUB01", name: "Cửa hàng A" }],
  default: true,
};
const otp = { otpSessionId: "session-1", otp: "123456" };
const envelope = (data?: unknown) => ({ success: true, ...(data === undefined ? {} : { data }) });
const page = (content: unknown[], totalElements = content.length) => ({
  content,
  totalElements,
  totalPages: 1,
  number: 0,
  size: 10,
});

beforeEach(() => {
  vi.stubEnv("MERCHANT_BASE_URL", base);
  vi.stubEnv("IDENTITY_BASE_URL", "https://identity.test");
});

describe("bank account service", () => {
  it("reads the merchant portal list, lets the BE scope by session (no merchantId sent) and normalizes the default flag", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(portalUrl, ({ request }) => {
      query = new URL(request.url).searchParams;
      return HttpResponse.json(envelope(page([account], 11)));
    }));
    const result = await listBankAccounts({
      page: 2, pageSize: 10, merchantId, assignmentStatus: "ASSIGNED", accountStatus: "VERIFIED", query: "7890",
    });
    expect(result).toMatchObject({ success: true, data: { total: 11, rows: [{ id, isDefault: true, assignedSubMerchants: [{ code: "SUB01" }] }] } });
    expect(Object.fromEntries(query!)).toEqual({ page: "2", size: "10", assignmentStatus: "ASSIGNED", accountStatus: "VERIFIED", query: "7890" });
  });

  it("maps an empty Page", async () => {
    mswServer.use(http.get(portalUrl, () => HttpResponse.json(envelope(page([], 0)))));
    expect(await listBankAccounts({ page: 1, pageSize: 10, merchantId })).toEqual({
      success: true,
      data: { rows: [], total: 0 },
    });
  });

  it("encodes the id and rejects a malformed account", async () => {
    let requested = "";
    mswServer.use(http.get(`${portalUrl}/*`, ({ request }) => {
      requested = new URL(request.url).pathname;
      return HttpResponse.json(envelope({ id }));
    }));
    expect(await getBankAccount("a/b?c")).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } });
    expect(requested).toBe("/api/v1/merchant/bank-accounts/a%2Fb%3Fc");
  });

  it("creates with the nested OTP confirmation and accepts a bare account response", async () => {
    let body: unknown;
    mswServer.use(http.post(accountsUrl, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(account), { status: 201 });
    }));
    const result = await createBankAccount({
      merchantId,
      bankCode: "VCB",
      accountNumber: "1234567890",
      accountName: "CONG TY A",
      assignSubMerchantIds: ["44444444-4444-4444-8444-444444444444"],
      otp,
    });
    expect(body).toMatchObject({ merchantId, bankCode: "VCB", assignSubMerchantIds: ["44444444-4444-4444-8444-444444444444"], otp });
    expect(result).toMatchObject({ success: true, data: { account: { id } } });
  });

  it("updates with version and the new Sub list, and reads the applied account (no pending request in v2)", async () => {
    let body: unknown;
    mswServer.use(http.put(`${accountsUrl}/${id}`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ account, applied: true, pendingChangeRequest: null }));
    }));
    const result = await updateBankAccount(id, { version: 3, accountNumber: "9999999999", assignSubMerchantIds: [], otp });
    expect(body).toEqual({ version: 3, accountNumber: "9999999999", assignSubMerchantIds: [], otp });
    expect(result).toMatchObject({ success: true, data: { account: { id, accountStatus: "VERIFIED" } } });
  });

  it("keeps the message and code of a stale version (409)", async () => {
    mswServer.use(http.put(`${accountsUrl}/${id}`, () =>
      HttpResponse.json({ success: false, message: "Dữ liệu đã thay đổi", errorCode: "VERSION_CONFLICT" }, { status: 409 }),
    ));
    expect(await updateBankAccount(id, { version: 1 })).toMatchObject({
      success: false,
      error: { status: 409, code: "VERSION_CONFLICT", message: "Dữ liệu đã thay đổi" },
    });
  });

  it("keeps the code of a wrong OTP so the UI can tell it apart", async () => {
    mswServer.use(http.post(accountsUrl, () =>
      HttpResponse.json({ success: false, message: "MERCHANT_SENSITIVE_OTP_INVALID" }, { status: 400 }),
    ));
    const result = await createBankAccount({ merchantId, bankCode: "VCB", accountNumber: "123456", accountName: "A", otp });
    expect(result).toMatchObject({ success: false, error: { status: 400, code: "MERCHANT_SENSITIVE_OTP_INVALID" } });
  });

  it("deletes with OTP and an optional reason and accepts an empty payload (C10)", async () => {
    const bodies: unknown[] = [];
    mswServer.use(http.delete(`${accountsUrl}/${id}`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(envelope());
    }));
    expect(await deleteBankAccount(id, { otp })).toEqual({ success: true, data: undefined });
    expect(await deleteBankAccount(id, { reason: "Không còn dùng", otp })).toMatchObject({ success: true });
    expect(bodies).toEqual([{ otp }, { reason: "Không còn dùng", otp }]);
  });

  it("sets the default account", async () => {
    mswServer.use(http.put(`${accountsUrl}/${id}/default`, () =>
      HttpResponse.json(envelope({ account, applied: true })),
    ));
    expect(await setDefaultBankAccount(id)).toMatchObject({ success: true, data: { account: { id } } });
  });

  it("requests a bank-change OTP challenge", async () => {
    let body: unknown;
    mswServer.use(http.post(otpUrl, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({
        otpSessionId: "session-1",
        maskedRecipient: "n***@mail.vn",
        expiresInSeconds: 300,
        canResendAfterSeconds: 60,
      }));
    }));
    expect(await requestSensitiveOtp("BANK_ACCOUNT_CHANGE", id)).toMatchObject({
      success: true,
      data: { otpSessionId: "session-1", canResendAfterSeconds: 60 },
    });
    expect(body).toEqual({ operation: "BANK_ACCOUNT_CHANGE", targetId: id });
  });

  // B5 (QT-07): OTP xoá TK xin ở endpoint riêng của TK để BE gắn ngữ cảnh BANK_ACCOUNT_DELETE:<id>.
  it("requests the delete OTP challenge of one account (B5)", async () => {
    let called = 0;
    mswServer.use(http.post(`${base}/api/v1/merchant/bank-accounts/${id}/delete/otp-challenge`, () => {
      called += 1;
      return HttpResponse.json(envelope({
        otpSessionId: "session-2",
        maskedRecipient: "n***@mail.vn",
        expiresInSeconds: 300,
        canResendAfterSeconds: 60,
      }));
    }));
    expect(await requestBankDeleteOtp(id)).toMatchObject({ success: true, data: { otpSessionId: "session-2" } });
    expect(called).toBe(1);
  });
});
