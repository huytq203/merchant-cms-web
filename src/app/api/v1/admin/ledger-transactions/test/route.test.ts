import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, listLedgerTransactions } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  listLedgerTransactions: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession }));
vi.mock("@/server/modules/ledger-transactions/ledger-transaction.service", () => ({ listLedgerTransactions }));
import { GET } from "../route";

const sub = "33333333-3333-4333-8333-333333333333";
const session = (permissions: string[]) => ({ merchantIds: ["m"], subMerchantIds: [sub], permissions });

beforeEach(() => {
  vi.clearAllMocks();
  getServerSession.mockResolvedValue(session(["VIEW_TRANSACTION"]));
  listLedgerTransactions.mockResolvedValue({ success: true, data: { rows: [], total: 0 } });
});

describe("GET /api/v1/admin/ledger-transactions", () => {
  it("thiếu VIEW_TRANSACTION: 403, không gọi BE", async () => {
    getServerSession.mockResolvedValue(session(["VIEW_ORDER"]));
    const response = await GET(new Request("http://localhost/api/v1/admin/ledger-transactions"));
    expect(response.status).toBe(403);
    expect(listLedgerTransactions).not.toHaveBeenCalled();
  });

  it("chuyển bộ lọc đã làm sạch cho BE; giá trị lạ bị bỏ", async () => {
    const response = await GET(new Request(
      `http://localhost/api/v1/admin/ledger-transactions?page=2&pageSize=50&fromDate=2026-12-01&toDate=2026-12-04`
        + `&subMerchantIds=${sub},khong-phai-uuid&type=REFUND&direction=UP&keyword=%20MF001%20&minAmount=-1&maxAmount=5000`,
    ));
    expect(response.status).toBe(200);
    expect(listLedgerTransactions).toHaveBeenCalledWith({
      page: 2,
      pageSize: 50,
      fromDate: "2026-12-01",
      toDate: "2026-12-04",
      subMerchantIds: [sub],
      type: "REFUND",
      keyword: "MF001",
      maxAmount: 5000,
    });
  });

  it("lỗi BE (sổ phụ chưa trả lời) giữ câu tiếng Việt", async () => {
    listLedgerTransactions.mockResolvedValue({
      success: false,
      error: { status: 503, code: "5850", message: "Chưa đọc được giao dịch từ sổ phụ; vui lòng thử lại sau" },
    });
    const response = await GET(new Request("http://localhost/api/v1/admin/ledger-transactions"));
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect((await response.json()).message).toContain("sổ phụ");
  });
});
