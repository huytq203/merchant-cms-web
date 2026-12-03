import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { mswServer } from "@/test/msw";
import { createSubMerchant, getSubMerchant, listSubMerchants, lockSubMerchant, unlockSubMerchant, updateSubMerchant } from "../sub-merchant.service";

const BASE = "https://merchant.test";
const PATH = `${BASE}/api/v1/merchant/sub-merchants`;
const LIST_PATH = PATH;
const merchantId = "11111111-1111-4111-8111-111111111111";
const detail = { id: "22222222-2222-4222-8222-222222222222", merchantId, code: "SUB", name: "Sub-merchant", status: "ACTIVE", isDefault: false, taxCodeEditable: true, phone: { value: null, source: null, inherited: true, suspended: false }, address: { value: null, source: null, inherited: true, suspended: false } };
const row = { id: detail.id, merchantId, code: detail.code, name: detail.name, status: detail.status, isDefault: false };
const values = { name: " Sub-merchant ", mccCode: "", contractStagingId: "", inheritPhone: true, phone: "", inheritAddress: false, address: "Hà Nội" };
const envelope = (data: unknown) => ({ success: true, data });
const page = (content: unknown[], totalElements = content.length) => ({ content, totalElements, totalPages: 1, number: 0, size: 10 });

vi.mock("@/lib/auth/session-cookies", () => ({ readAccessToken: async () => null }));

beforeEach(() => {
  vi.stubEnv("MERCHANT_BASE_URL", BASE);
  vi.stubEnv("IDENTITY_BASE_URL", "https://identity.test");
});

describe("sub merchant service", () => {
  it("sends only one-based pagination to the merchant endpoint when no filter is set", async () => {
    let query: URLSearchParams | undefined;
    mswServer.use(http.get(LIST_PATH, ({ request }) => { query = new URL(request.url).searchParams; return HttpResponse.json(envelope(page([row], 17))); }));
    expect(await listSubMerchants({ page: 2, pageSize: 10 })).toEqual({ success: true, data: { rows: [expect.objectContaining(row)], total: 17 } });
    expect(Object.fromEntries(query!)).toEqual({ page: "2", size: "10" });
  });
  it("asks the merchant endpoint for one merchant's outlets when a merchant is given", async () => {
    const queries: URLSearchParams[] = [];
    mswServer.use(http.get(LIST_PATH, ({ request }) => { queries.push(new URL(request.url).searchParams); return HttpResponse.json(envelope(page([row], 1))); }));
    await listSubMerchants({ page: 1, pageSize: 10, merchantId });
    expect(Object.fromEntries(queries[0]!)).toEqual({ page: "1", size: "10", merchantId });
  });
  it("sends the code, name and status filters to the BE in one call and keeps its page and total", async () => {
    // Tối ưu Portal 11/11: BE lọc tên/mã/trạng thái; không còn đọc 10 trang x 100 dòng rồi tự lọc.
    const queries: URLSearchParams[] = [];
    mswServer.use(http.get(LIST_PATH, ({ request }) => { queries.push(new URL(request.url).searchParams); return HttpResponse.json(envelope(page([row], 37))); }));
    const result = await listSubMerchants({ page: 3, pageSize: 10, code: "S002", name: "cửa hàng", status: "INACTIVE" });
    expect(queries).toHaveLength(1);
    expect(Object.fromEntries(queries[0]!)).toEqual({ page: "3", size: "10", code: "S002", name: "cửa hàng", status: "INACTIVE" });
    expect(result).toEqual({ success: true, data: { rows: [expect.objectContaining(row)], total: 37 } });
  });
  it("maps an empty Page", async () => {
    mswServer.use(http.get(LIST_PATH, () => HttpResponse.json(envelope(page([], 0)))));
    expect(await listSubMerchants({ page: 1, pageSize: 10 })).toEqual({ success: true, data: { rows: [], total: 0 } });
  });
  it("preserves a BE 403", async () => {
    mswServer.use(http.get(LIST_PATH, () => HttpResponse.json({ success: false, message: "Cấm truy cập" }, { status: 403 })));
    const result = await listSubMerchants({ page: 1, pageSize: 10 });
    expect(result).toMatchObject({ success: false, error: { status: 403 } });
  });
  it("creates with the mapped body", async () => {
    let body: unknown;
    mswServer.use(http.post(PATH, async ({ request }) => { body = await request.json(); return HttpResponse.json(envelope(detail)); }));
    expect(await createSubMerchant(values, merchantId)).toMatchObject({ success: true, data: detail });
    expect(body).toEqual({ merchantId, name: "Sub-merchant", inheritPhone: true, inheritAddress: false, address: "Hà Nội" });
  });
  it("updates with PUT without merchantId and includes version (TB-7)", async () => {
    let body: unknown;
    mswServer.use(http.put(`${PATH}/${detail.id}`, async ({ request }) => { body = await request.json(); return HttpResponse.json(envelope(detail)); }));
    expect(await updateSubMerchant(detail.id, values, 2)).toMatchObject({ success: true });
    expect(body).toEqual({ name: "Sub-merchant", inheritPhone: true, inheritAddress: false, address: "Hà Nội", version: 2 });
  });
  it.each(["lock", "unlock"] as const)("posts a reason to %s", async (action) => {
    let body: unknown;
    mswServer.use(http.post(`${PATH}/${detail.id}/${action}`, async ({ request }) => { body = await request.json(); return HttpResponse.json(envelope(detail)); }));
    const result = await (action === "lock" ? lockSubMerchant : unlockSubMerchant)(detail.id, "Lý do hợp lệ");
    expect(result).toMatchObject({ success: true });
    expect(body).toEqual({ reason: "Lý do hợp lệ" });
  });
  it("rejects a detail missing status", async () => {
    const { status, ...invalid } = detail;
    void status;
    mswServer.use(http.get(`${PATH}/${detail.id}`, () => HttpResponse.json(envelope(invalid))));
    expect(await getSubMerchant(detail.id)).toMatchObject({ success: false, error: { code: "INVALID_RESPONSE" } });
  });
  it("forwards the receiving-account and created-date filters to the merchant endpoint together with the name", async () => {
    const queries: URLSearchParams[] = [];
    mswServer.use(http.get(LIST_PATH, ({ request }) => { queries.push(new URL(request.url).searchParams); return HttpResponse.json(envelope(page([row], 1))); }));
    await listSubMerchants({ page: 1, pageSize: 10, hasBankAccount: false, createdFrom: "2026-09-01", createdTo: "2026-09-30" });
    await listSubMerchants({ page: 1, pageSize: 10, name: "sub", hasBankAccount: true });
    expect(Object.fromEntries(queries[0]!)).toEqual({ page: "1", size: "10", hasBankAccount: "false", createdFrom: "2026-09-01", createdTo: "2026-09-30" });
    expect(Object.fromEntries(queries[1]!)).toEqual({ page: "1", size: "10", name: "sub", hasBankAccount: "true" });
  });
  it("reads the overview columns of the Portal list row", async () => {
    const overview = {
      ...row,
      businessField: "Bán lẻ",
      createdAt: "2026-09-28T10:00:00",
      terminalCount: 2,
      terminalCountByType: { POS: 1, ONLINE: 0, QR: 1 },
      settlementBankAccount: { id: "44444444-4444-4444-8444-444444444444", bankCode: "VPB", maskedAccountNo: "*********2111", accountStatus: "LOCKED", locked: true },
      revenue7d: 1748000,
    };
    mswServer.use(http.get(LIST_PATH, () => HttpResponse.json(envelope(page([overview], 1)))));
    const result = await listSubMerchants({ page: 1, pageSize: 10 });
    expect(result).toMatchObject({ success: true, data: { rows: [{ terminalCount: 2, revenue7d: 1748000, settlementBankAccount: { bankCode: "VPB", accountStatus: "LOCKED", locked: true } }] } });
  });
});
