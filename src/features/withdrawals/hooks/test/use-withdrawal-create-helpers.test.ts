import { describe, expect, it } from "vitest";
import { todayIsoDate } from "../use-withdrawal-create-helpers";

describe("todayIsoDate", () => {
  // 18:30 UTC ngày 02/12 đã là 01:30 ngày 03/12 ở Việt Nam: ngày chốt mặc định phải là 03/12 bất kể múi máy.
  it("lấy ngày theo giờ Việt Nam, không theo múi giờ trình duyệt", () => {
    expect(todayIsoDate(new Date("2026-12-02T18:30:00Z"))).toBe("2026-12-03");
    expect(todayIsoDate(new Date("2026-12-03T16:59:59Z"))).toBe("2026-12-03");
    expect(todayIsoDate(new Date("2026-12-03T17:00:00Z"))).toBe("2026-12-04");
  });
});
