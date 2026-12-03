import { describe, expect, it } from "vitest";
import { customAmountError, parseCustomWithdrawalAmount, withdrawalBlocker, zeroNetExplanation } from "../withdrawal-limits";

const balance = {
  readyAmount: 5_000_000,
  dailyLimitRemaining: 500_000_000,
  dailyCountRemaining: 3,
  minimumAmount: 10_000,
  maximumAmount: null,
};

describe("withdrawalBlocker", () => {
  it("lets the ready amount through when every limit allows it and says nothing while the balance is unknown", () => {
    expect(withdrawalBlocker(balance)).toBeNull();
    expect(withdrawalBlocker({ ...balance, dailyLimitRemaining: null, dailyCountRemaining: null })).toBeNull();
    expect(withdrawalBlocker(undefined)).toBeNull();
  });

  it("blocks a Sub that withdraws automatically before any amount rule", () => {
    expect(withdrawalBlocker({ ...balance, automaticSettlement: true })).toMatch(/Điểm bán đang rút tự động theo chu kỳ/);
    expect(withdrawalBlocker({ ...balance, readyAmount: 0, automaticSettlement: true })).toMatch(/rút tự động/);
    expect(withdrawalBlocker({ ...balance, automaticSettlement: false })).toBeNull();
  });

  it("blocks when nothing is ready to withdraw", () => {
    expect(withdrawalBlocker({ ...balance, readyAmount: 0 })).toMatch(/Chưa có khoản nào sẵn sàng/);
  });

  it("blocks with the BE's own words when the remainder after the escrow setoff cannot pay the fee", () => {
    const message = "Số tiền còn lại sau cấn trừ ký quỹ không đủ trả phí rút";
    expect(withdrawalBlocker({ ...balance, blocker: "FEE_EXCEEDS_REMAINDER", blockerMessage: message })).toBe(message);
    // A BE blocker without its sentence still blocks, in the same words.
    expect(withdrawalBlocker({ ...balance, blocker: "FEE_EXCEEDS_REMAINDER", blockerMessage: null })).toBe(message);
    // An older BE that still sends a negative net is blocked the same way.
    expect(withdrawalBlocker({ ...balance, netReceived: -3_000 })).toBe(message);
    // Automatic mode and "nothing ready" still come first.
    expect(withdrawalBlocker({ ...balance, readyAmount: 0, blocker: "FEE_EXCEEDS_REMAINDER" })).toMatch(/Chưa có khoản nào sẵn sàng/);
  });

  it("does not block a zero net payout: that one is confirmed on the review step", () => {
    expect(withdrawalBlocker({ ...balance, netReceived: 0, blocker: null })).toBeNull();
  });

  it("names the first limit the ready amount breaks", () => {
    expect(withdrawalBlocker({ ...balance, dailyCountRemaining: 0 })).toMatch(/số lần rút/);
    expect(withdrawalBlocker({ ...balance, readyAmount: 5_000 })).toMatch(/tối thiểu/);
    expect(withdrawalBlocker({ ...balance, maximumAmount: 1_000_000 })).toMatch(/tối đa mỗi lần/);
    expect(withdrawalBlocker({ ...balance, dailyLimitRemaining: 1_000_000 })).toMatch(/hạn mức rút còn lại/);
  });
});

describe("C1 + C2 amount validation & zero-net explanation", () => {
  it("parse và kiểm tra số tiền rút tùy chỉnh không vượt quá khả dụng của nguồn", () => {
    expect(parseCustomWithdrawalAmount("1.500.000")).toBe(1_500_000);
    expect(parseCustomWithdrawalAmount("0")).toBeNull();
    expect(parseCustomWithdrawalAmount("abc")).toBeNull();
    expect(customAmountError("", 1_000_000)).toMatch(/nhập số tiền/);
    expect(customAmountError("0", 1_000_000)).toMatch(/lớn hơn 0/);
    expect(customAmountError("1500000", 1_000_000)).toMatch(/vượt quá số dư khả dụng/);
    expect(customAmountError("800000", 1_000_000)).toBeNull();
  });

  // Dấu `.`/`,` chỉ hợp lệ khi đúng nhóm nghìn; "1,5" không được hiểu thành 15.
  it("chỉ nhận dấu chấm/phẩy khi đúng nhóm nghìn", () => {
    expect(parseCustomWithdrawalAmount("1500000")).toBe(1_500_000);
    expect(parseCustomWithdrawalAmount(" 1.500.000 ")).toBe(1_500_000);
    expect(parseCustomWithdrawalAmount("1,500,000")).toBe(1_500_000);
    expect(parseCustomWithdrawalAmount("15.000")).toBe(15_000);
    expect(parseCustomWithdrawalAmount("1,5")).toBeNull();
    expect(parseCustomWithdrawalAmount("1.50")).toBeNull();
    expect(parseCustomWithdrawalAmount("1.5000")).toBeNull();
    expect(parseCustomWithdrawalAmount("1000.000.000")).toBeNull();
    expect(parseCustomWithdrawalAmount("1.000,000")).toBeNull();
    expect(parseCustomWithdrawalAmount("1 000")).toBeNull();
    expect(customAmountError("1,5", 1_000_000)).toMatch(/Số tiền phải là số nguyên/);
  });

  it("giải thích thực nhận bằng 0 theo thứ tự C2 (phí trước, cấn trừ ký quỹ sau)", () => {
    const text = zeroNetExplanation({ readyAmount: 100_000, fee: 5_500, setoff: 94_500, escrowShortfallAfter: 50_000 });
    expect(text).toContain("trả phí rút (5.500 vnđ)");
    expect(text).toContain("cấn trừ ký quỹ (94.500 vnđ)");
    expect(text).toContain("50.000 vnđ");
  });
});
