import { describe, expect, it } from "vitest";
import { defaultLedgerRange, parseLedgerSearchParams, toLedgerSearchParams, validateLedgerFilter } from "../utils/ledger-filter";

// 03/12 18:30 UTC = 04/12 01:30 giờ Việt Nam: "hôm nay" phải là 04/12 dù server chạy UTC.
const NOW = new Date("2026-12-03T18:30:00Z");

describe("parseLedgerSearchParams", () => {
  it("URL trống: 7 ngày gần nhất theo giờ Việt Nam, trang 1, 20 dòng", () => {
    expect(defaultLedgerRange(NOW)).toEqual({ fromDate: "2026-11-28", toDate: "2026-12-04" });
    expect(parseLedgerSearchParams({}, NOW)).toEqual({ page: 1, pageSize: 20, fromDate: "2026-11-28", toDate: "2026-12-04" });
  });

  it("thiếu một đầu ngày thì cả khoảng về mặc định", () => {
    expect(parseLedgerSearchParams({ fromDate: "2026-10-01" }, NOW).fromDate).toBe("2026-11-28");
  });

  it("khoảng ngày không có thật, đảo ngược hoặc quá 92 ngày thì về mặc định", () => {
    const from = (fromDate: string, toDate: string) => parseLedgerSearchParams({ fromDate, toDate }, NOW).fromDate;
    expect(from("2026-02-31", "2026-03-02")).toBe("2026-11-28");
    expect(from("2026-12-04", "2026-12-01")).toBe("2026-11-28");
    expect(from("2026-09-03", "2026-12-04")).toBe("2026-11-28");
    expect(from("2026-09-04", "2026-12-04")).toBe("2026-09-04");
  });

  it("số tiền có khoảng trắng, dạng mũ hoặc vượt số nguyên an toàn bị bỏ", () => {
    const filter = parseLedgerSearchParams({ minAmount: " 5", maxAmount: "1e3" }, NOW);
    expect(filter.minAmount).toBeUndefined();
    expect(filter.maxAmount).toBeUndefined();
    expect(parseLedgerSearchParams({ maxAmount: "9007199254740993" }, NOW).maxAmount).toBeUndefined();
  });

  it("đọc rồi ghi lại URL không đổi bộ lọc", () => {
    const filter = parseLedgerSearchParams({
      page: "3", pageSize: "50", fromDate: "2026-12-01", toDate: "2026-12-04", type: "WITHDRAWAL",
      direction: "DEBIT", pocket: "OTHER", keyword: "RT01", minAmount: "0", maxAmount: "100",
    }, NOW);
    expect(parseLedgerSearchParams(Object.fromEntries(toLedgerSearchParams(filter)), NOW)).toEqual(filter);
  });
});

describe("validateLedgerFilter", () => {
  it("92 ngày được, 93 ngày bị chặn; ngày đảo ngược bị chặn", () => {
    expect(validateLedgerFilter({ fromDate: "2026-09-04", toDate: "2026-12-04" })).toBeUndefined();
    expect(validateLedgerFilter({ fromDate: "2026-09-03", toDate: "2026-12-04" })).toContain("tối đa 92 ngày");
    expect(validateLedgerFilter({ fromDate: "2026-12-05", toDate: "2026-12-04" })).toContain("trước hoặc bằng");
  });

  it("thiếu ngày hoặc số tiền từ > đến", () => {
    expect(validateLedgerFilter({ fromDate: "", toDate: "2026-12-04" })).toBe("Vui lòng chọn khoảng thời gian");
    expect(validateLedgerFilter({ fromDate: "2026-12-01", toDate: "2026-12-04", minAmount: 10, maxAmount: 5 }))
      .toBe("Số tiền từ không được lớn hơn số tiền đến");
  });
});
