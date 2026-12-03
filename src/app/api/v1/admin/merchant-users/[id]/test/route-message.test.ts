import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mswServer } from "@/test/msw";

const { getServerSession } = vi.hoisted(() => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/lib/auth/session-cookies", () => ({ readAccessToken: async () => null }));
import { PUT } from "../route";

const id = "11111111-1111-4111-8111-111111111111";
const merchantId = "22222222-2222-4222-8222-222222222222";
const groupId = "33333333-3333-4333-8333-333333333333";
const base = `https://merchant.test/api/v1/merchant/merchant-users/${id}`;
const detail = {
  id, keycloakUserId: "kc", email: "user@example.com", fullName: "User", phone: null, active: false, locked: false,
  groups: [groupId], merchantIds: [merchantId], subMerchantIds: [], rolesText: "Vận hành", createdAt: "2026-10-05T10:00:00",
};

beforeEach(() => {
  vi.stubEnv("MERCHANT_BASE_URL", "https://merchant.test");
  vi.stubEnv("IDENTITY_BASE_URL", "https://identity.test");
  getServerSession.mockResolvedValue({ userId: "actor", permissions: ["MANAGE_USER"], merchantIds: [merchantId], subMerchantIds: [] });
});

describe("merchant user PUT route", () => {
  it("hands the BE message to the browser in X-Api-Message", async () => {
    mswServer.use(
      http.get(base, () => HttpResponse.json({ success: true, message: "success", detail: "Get success", data: detail })),
      http.put(base, () => HttpResponse.json({ success: true, message: "success", detail: "Update success", data: { id } })),
    );
    const request = new Request(`http://localhost${new URL(base).pathname}`, {
      method: "PUT",
      body: JSON.stringify({ fullName: "User", phone: "0912345678", version: 1 }),
    });
    const response = await PUT(request, { params: Promise.resolve({ id }) });
    expect(response.status).toBe(200);
    expect(decodeURIComponent(response.headers.get("X-Api-Message") ?? "")).toBe("Update success");
  });

  it("rejects missing version with 400 and preserves 409 conflict message (TB-7)", async () => {
    const missing = new Request(`http://localhost${new URL(base).pathname}`, {
      method: "PUT",
      body: JSON.stringify({ fullName: "User" }),
    });
    expect((await PUT(missing, { params: Promise.resolve({ id }) })).status).toBe(400);
    const conflictMessage = "Dữ liệu đã được người khác cập nhật, vui lòng tải lại trước khi lưu";
    mswServer.use(
      http.get(base, () => HttpResponse.json({ success: true, message: "success", detail: "Get success", data: detail })),
      http.put(base, () => HttpResponse.json({ success: false, message: "CONCURRENT_MODIFICATION", detail: conflictMessage }, { status: 409 })),
    );
    const stale = new Request(`http://localhost${new URL(base).pathname}`, {
      method: "PUT",
      body: JSON.stringify({ fullName: "User", version: 0 }),
    });
    const response = await PUT(stale, { params: Promise.resolve({ id }) });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ message: conflictMessage, code: "CONCURRENT_MODIFICATION" });
  });

  it.each([{ fullName: "Tên Mới", version: 1 }, { fullName: "Tên Mới", phone: "", version: 1 }])("saves without a phone (keeps the old one): %j", async (payload) => {
    mswServer.use(
      http.get(base, () => HttpResponse.json({ success: true, message: "success", detail: "Get success", data: detail })),
      http.put(base, () => HttpResponse.json({ success: true, message: "success", detail: "Update success", data: { id } })),
    );
    const request = new Request(`http://localhost${new URL(base).pathname}`, { method: "PUT", body: JSON.stringify(payload) });
    expect((await PUT(request, { params: Promise.resolve({ id }) })).status).toBe(200);
  });

  it("still rejects a malformed new phone", async () => {
    const request = new Request(`http://localhost${new URL(base).pathname}`, { method: "PUT", body: JSON.stringify({ fullName: "Tên Mới", phone: "123", version: 1 }) });
    expect((await PUT(request, { params: Promise.resolve({ id }) })).status).toBe(400);
  });

  it.each(["", "   "])("drops an empty phone (%j) instead of forwarding it to the BE", async (phone) => {
    let sent: Record<string, unknown> | undefined;
    mswServer.use(
      http.get(base, () => HttpResponse.json({ success: true, message: "success", detail: "Get success", data: detail })),
      http.put(base, async ({ request: incoming }) => {
        sent = (await incoming.json()) as Record<string, unknown>;
        return HttpResponse.json({ success: true, message: "success", detail: "Update success", data: { id } });
      }),
    );
    const request = new Request(`http://localhost${new URL(base).pathname}`, { method: "PUT", body: JSON.stringify({ fullName: "Tên Mới", phone, version: 2 }) });
    expect((await PUT(request, { params: Promise.resolve({ id }) })).status).toBe(200);
    expect(sent).toEqual({ fullName: "Tên Mới", version: 2 });
  });
});
