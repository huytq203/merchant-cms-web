import { describe, expect, it } from "vitest";
import { parseWithdrawalSearchParams, toWithdrawalSearchParams, withdrawalQueries } from "../withdrawal-queries";

describe("withdrawal search params", () => {
  it("falls back to safe defaults for malformed pagination", () => {
    expect(parseWithdrawalSearchParams({ page: "0", pageSize: "500" })).toEqual({ page: 1, pageSize: 10 });
  });

  it("keeps a valid stage, trimmed code and calendar days, and drops malformed ones", () => {
    expect(parseWithdrawalSearchParams({
      page: "3", pageSize: "50", status: "PROCESSING", transactionCode: " WD1 ",
      createdFrom: "2026-01-01", createdTo: "2026-01-31",
    })).toEqual({
      page: 3, pageSize: 50, statusGroup: "PROCESSING", transactionCode: "WD1",
      createdFrom: "2026-01-01", createdTo: "2026-01-31",
    });
    expect(parseWithdrawalSearchParams({ status: "PENDINGX", createdFrom: "01/01/2026", createdTo: "2026-13-40" }))
      .toEqual({ page: 1, pageSize: 10 });
  });

  it("puts every filter into the page URL and the query key", () => {
    const filter = { page: 2, pageSize: 20, statusGroup: "COMPLETED", transactionCode: "WD", createdFrom: "2026-01-01" } as const;
    const subs = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
    expect(toWithdrawalSearchParams({ ...filter, subMerchantIds: subs }).get("subMerchantIds")).toBe(subs.join(","));
    expect(parseWithdrawalSearchParams({ subMerchantIds: subs.join(",") })).toMatchObject({ subMerchantIds: subs });
    expect(toWithdrawalSearchParams(filter).toString())
      .toBe("page=2&pageSize=20&transactionCode=WD&status=COMPLETED&createdFrom=2026-01-01");
    expect(withdrawalQueries.list(filter).queryKey).toEqual(["withdrawals", "list", filter]);
    expect(withdrawalQueries.list({ ...filter, page: 3 }).queryKey).not.toEqual(withdrawalQueries.list(filter).queryKey);
  });

  it("keys the balance by Sub, and asks nothing until a Sub is chosen", () => {
    expect(withdrawalQueries.balance("a").queryKey).toEqual(["withdrawals", "balance", "a", ""]);
    expect(withdrawalQueries.balance("a").queryKey).not.toEqual(withdrawalQueries.balance("b").queryKey);
    expect(withdrawalQueries.balance("a").enabled).toBe(true);
    expect(withdrawalQueries.balance("").enabled).toBe(false);
  });

  it("keys the balance by the chosen account too, so changing the account prices the fee again", () => {
    expect(withdrawalQueries.balance("a", "acc-1").queryKey).toEqual(["withdrawals", "balance", "a", "acc-1"]);
    expect(withdrawalQueries.balance("a", "acc-1").queryKey).not.toEqual(withdrawalQueries.balance("a", "acc-2").queryKey);
    // Danh sách TK chưa về thì chưa hỏi (tránh một lần hỏi thừa không có TK).
    expect(withdrawalQueries.balance("a", "", false).enabled).toBe(false);
  });

  it("keys the receiving account by sub-merchant so a change refetches", () => {
    expect(withdrawalQueries.receivingAccount("a").queryKey).not.toEqual(withdrawalQueries.receivingAccount("b").queryKey);
    // Chưa chọn Sub thì không gọi.
    expect(withdrawalQueries.receivingAccount("").enabled).toBe(false);
    expect(withdrawalQueries.receivingAccount("a").enabled).toBe(true);
  });
});

describe("withdrawal pockets (GĐ6)", () => {
  it("balanceQueryKeyIncludesPocket: đổi nguồn là hỏi lại số dư", () => {
    const wallet = withdrawalQueries.balance("a", "acc", true, "WALLET");
    const other = withdrawalQueries.balance("a", "acc", true, "OTHER");
    expect(wallet.queryKey).not.toEqual(other.queryKey);
    expect(wallet.queryKey).not.toEqual(withdrawalQueries.balance("a", "acc").queryKey);
    expect(wallet.queryKey).toEqual(["withdrawals", "balance", "a", "acc", "WALLET"]);
  });

  it("listPassesPocketFilter: bộ lọc nguồn nằm trong URL trang, khoá query và bị bỏ khi không hợp lệ", () => {
    expect(parseWithdrawalSearchParams({ pocket: "OTHER" })).toMatchObject({ pocket: "OTHER" });
    expect(parseWithdrawalSearchParams({ pocket: "X" })).toEqual({ page: 1, pageSize: 10 });
    const filter = { page: 1, pageSize: 10, pocket: "WALLET" } as const;
    expect(toWithdrawalSearchParams(filter).get("pocket")).toBe("WALLET");
    expect(withdrawalQueries.list(filter).queryKey).not.toEqual(withdrawalQueries.list({ page: 1, pageSize: 10 }).queryKey);
  });
});

describe("C1 preview & cutoffPreview query options", () => {
  it("tách query key theo số tiền, nguồn, hình thức và chỉ bật khi có Sub", () => {
    const q1 = withdrawalQueries.preview({ subMerchantId: "a", withdrawalMode: "BY_AMOUNT", pocket: "WALLET", amount: 500_000 });
    const q2 = withdrawalQueries.preview({ subMerchantId: "a", withdrawalMode: "BY_AMOUNT", pocket: "WALLET", amount: 800_000 });
    expect(q1.queryKey).not.toEqual(q2.queryKey);
    expect(q1.enabled).toBe(true);
    expect(withdrawalQueries.preview({ subMerchantId: "" }).enabled).toBe(false);
    expect(withdrawalQueries.preview({ subMerchantId: "a" }, false).enabled).toBe(false);
  });

  it("tách query key cutoffPreview theo Sub, ngày chốt và TK nhận", () => {
    const c1 = withdrawalQueries.cutoffPreview({ subMerchantId: "a", cutoffDate: "2026-12-03" });
    const c2 = withdrawalQueries.cutoffPreview({ subMerchantId: "a", cutoffDate: "2026-12-02" });
    expect(c1.queryKey).not.toEqual(c2.queryKey);
    expect(c1.enabled).toBe(true);
    expect(withdrawalQueries.cutoffPreview({ subMerchantId: "" }).enabled).toBe(false);
  });
});
