import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getSubMerchant, updateSubMerchant } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getSubMerchant: vi.fn(),
  updateSubMerchant: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/sub-merchants/sub-merchant.service", () => ({
  getSubMerchant,
  updateSubMerchant,
}));
import { GET, PUT } from "../route";

const merchantId = "11111111-1111-4111-8111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
const ctx = { params: Promise.resolve({ id }) };
const values = {
  name: "Sub-merchant",
  mccCode: "5812",
  contractStagingId: "",
  inheritPhone: true,
  phone: "",
  inheritAddress: true,
  address: "",
};
const url = `http://localhost/api/v1/admin/sub-merchants/${id}`;
const request = () => new Request(url);
const put = (payload: unknown = { ...values, version: 1 }) => new Request(url, { method: "PUT", body: JSON.stringify(payload) });

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue({
    merchantIds: [merchantId],
    permissions: ["MANAGE_SUB_MERCHANT"],
  });
  getSubMerchant.mockResolvedValue({ success: true, data: { id, merchantId } });
});

describe("sub merchant detail route", () => {
  it("returns 401 without a session", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await GET(request(), ctx)).status).toBe(401);
    expect(getSubMerchant).not.toHaveBeenCalled();
  });

  it("returns 403 without permission", async () => {
    getServerSession.mockResolvedValue({ merchantIds: [merchantId], permissions: [] });
    expect((await GET(request(), ctx)).status).toBe(403);
    expect(getSubMerchant).not.toHaveBeenCalled();
  });

  it("returns 404 for another merchant before PUT", async () => {
    getSubMerchant.mockResolvedValue({ success: true, data: { id, merchantId: "other" } });
    expect((await PUT(put(), ctx)).status).toBe(404);
    expect(updateSubMerchant).not.toHaveBeenCalled();
  });

  it("returns detail", async () => {
    const response = await GET(request(), ctx);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id, merchantId });
  });

  it("requires version on update and preserves 409 conflicts (TB-7)", async () => {
    expect((await PUT(put(values), ctx)).status).toBe(400);
    expect(updateSubMerchant).not.toHaveBeenCalled();
    const conflictMessage = "Dữ liệu đã được người khác cập nhật, vui lòng tải lại trước khi lưu";
    updateSubMerchant.mockResolvedValue({ success: false, error: { status: 409, code: "CONCURRENT_MODIFICATION", message: conflictMessage } });
    const conflict = await PUT(put({ ...values, version: 0 }), ctx);
    expect(conflict.status).toBe(409);
    // `code` được chuyển về trình duyệt để form nhận đúng xung đột QT-11 (1006), không đoán theo mọi 409.
    expect(await conflict.json()).toEqual({ message: conflictMessage, code: "CONCURRENT_MODIFICATION" });
  });

  it("updates own detail with version (TB-7)", async () => {
    updateSubMerchant.mockResolvedValue({ success: true, data: { id, merchantId, name: "Sub-merchant", version: 2 } });
    const response = await PUT(put({ ...values, version: 1 }), ctx);
    expect(response.status).toBe(200);
    expect(updateSubMerchant).toHaveBeenCalledWith(id, values, 1);
  });
});
