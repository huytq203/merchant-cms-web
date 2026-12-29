import { describe, expect, it } from "vitest";
import {
  UTILITY_WAITING_LABEL,
  customerFeeAmount,
  customerPayableAmount,
  formatCountdown,
  isIssuancePending,
  isOrderPaid,
  isOrderQrExpired,
  isOrderSettling,
  isSenderFeeBearer,
  orderStatusLabel,
  parseExpiredAt,
  shouldPollOrderPayment,
  toOrderCreateRequest,
} from "../order-mapper";
import { generateOrderCode } from "../order-code";

const merchantId = "22222222-2222-4222-8222-222222222222";

describe("orderStatusLabel", () => {
  it("đơn tiện ích đang chờ khác nhãn đơn thu hộ đang chờ; trạng thái cuối dùng chung nhãn", () => {
    expect(orderStatusLabel({ status: "ACTIVE", origin: "UTILITY" })).toBe(UTILITY_WAITING_LABEL);
    expect(orderStatusLabel({ status: "ACTIVE", origin: "DYNAMIC" })).not.toBe(UTILITY_WAITING_LABEL);
    expect(orderStatusLabel({ status: "SUCCESS", origin: "UTILITY" })).toBe(orderStatusLabel({ status: "SUCCESS", origin: "DYNAMIC" }));
  });
});

describe("expiry", () => {
  it("reads a zone-less expiry as business time (UTC+7)", () => {
    expect(parseExpiredAt("2026-10-09T14:00:00")?.toISOString()).toBe("2026-10-09T07:00:00.000Z");
    expect(parseExpiredAt("2026-10-09T07:00:00Z")?.toISOString()).toBe("2026-10-09T07:00:00.000Z");
  });

  it("treats a missing or unreadable expiry as no expiry", () => {
    expect(parseExpiredAt(null)).toBeNull();
    expect(parseExpiredAt("not a date")).toBeNull();
    expect(isOrderQrExpired({ status: "ACTIVE", expiredAt: null }, new Date())).toBe(false);
  });

  it("expires only unpaid orders", () => {
    const past = "2000-01-01T00:00:00";
    expect(isOrderQrExpired({ status: "ACTIVE", expiredAt: past }, new Date())).toBe(true);
    expect(isOrderQrExpired({ status: "SUCCESS", expiredAt: past }, new Date())).toBe(false);
  });
});

describe("countdown", () => {
  const now = new Date("2026-10-09T07:00:00Z");

  it("counts down in hours, minutes and seconds, past 24 hours too", () => {
    expect(formatCountdown("2026-10-09T14:00:41", now)).toBe("00:00:41");
    expect(formatCountdown("2026-10-10T17:30:05", now)).toBe("27:30:05");
  });

  it("stops at zero and is absent without an expiry", () => {
    expect(formatCountdown("2026-10-09T13:00:00", now)).toBe("00:00:00");
    expect(formatCountdown(null, now)).toBeNull();
  });
});

describe("order code", () => {
  it("builds a dated code with four random digits", () => {
    expect(generateOrderCode(new Date(2026, 9, 9), () => 0)).toBe("DH261009-1000");
    expect(generateOrderCode(new Date(2026, 9, 9), () => 0.9999)).toBe("DH261009-9999");
  });
});

describe("create request", () => {
  it("sends the Terminal only when one was chosen", () => {
    const values = { orderCode: "A", productName: "Cà phê", amount: 1000, currency: "VND", paymentMethod: "QR" } as const;
    expect(toOrderCreateRequest(values, merchantId)).not.toHaveProperty("terminalId");
    // Merchant không chọn ngân hàng nhận tiền; BE gán theo phương thức (chốt 21/12/2026).
    expect(toOrderCreateRequest(values, merchantId)).not.toHaveProperty("bankCode");
    const terminalId = "55555555-5555-4555-8555-555555555555";
    expect(toOrderCreateRequest({ ...values, terminalId }, merchantId)).toMatchObject({ terminalId });
  });
});

describe("issuance pending", () => {
  it("is true only for an ACTIVE order whose payment code is still being created", () => {
    expect(isIssuancePending({ status: "ACTIVE", issuanceStatus: "PENDING" })).toBe(true);
    expect(isIssuancePending({ status: "ACTIVE", issuanceStatus: "ISSUED" })).toBe(false);
    expect(isIssuancePending({ status: "ACTIVE" })).toBe(false);
    expect(isIssuancePending({ status: "ACTIVE", issuanceStatus: null })).toBe(false);
    expect(isIssuancePending({ status: "CANCELLED", issuanceStatus: "PENDING" })).toBe(false);
  });
});

describe("customer payment breakdown (feeBearer & payableAmount)", () => {
  it("charges the customer amount + fee when feeBearer is SENDER", () => {
    const order = { amount: 100_000, feeAmount: 660, feeBearer: "SENDER" as const, payableAmount: 100_660 };
    expect(isSenderFeeBearer(order)).toBe(true);
    expect(customerFeeAmount(order)).toBe(660);
    expect(customerPayableAmount(order)).toBe(100_660);
  });

  it("shows zero customer fee and exact order amount when MERCHANT bears the fee", () => {
    const order = { amount: 100_000, feeAmount: 660, feeBearer: "MERCHANT" as const, payableAmount: 100_000 };
    expect(isSenderFeeBearer(order)).toBe(false);
    expect(customerFeeAmount(order)).toBe(0);
    expect(customerPayableAmount(order)).toBe(100_000);
  });

  it("treats zero fee under SENDER policy as zero customer fee", () => {
    const order = { amount: 100_000, feeAmount: 0, feeBearer: "SENDER" as const, payableAmount: 100_000 };
    expect(customerFeeAmount(order)).toBe(0);
    expect(customerPayableAmount(order)).toBe(100_000);
  });

  it("falls back safely when older BE omits feeBearer or payableAmount", () => {
    expect(customerFeeAmount({ amount: 100_000, feeAmount: 660 })).toBe(0);
    expect(customerPayableAmount({ amount: 100_000, feeAmount: 660 })).toBe(100_000);
    expect(customerPayableAmount({ amount: 100_000, feeAmount: 660, feeBearer: "SENDER" })).toBe(100_660);
    expect(customerFeeAmount({ amount: 100_000, feeAmount: null, feeBearer: "SENDER", payableAmount: 100_660 })).toBe(660);
  });
});

describe("payment polling guards", () => {
  const now = new Date("2026-12-25T07:00:00Z"); // 14:00 UTC+7

  it("recognizes every paid status consistently with customer-display", () => {
    for (const status of ["PAYMENT_CONFIRMED", "CREDIT_PENDING", "CREDIT_POSTING", "CREDIT_RECONCILIATION_REQUIRED", "SUCCESS"] as const) {
      expect(isOrderPaid(status)).toBe(true);
    }
    for (const status of ["PENDING", "ACTIVE", "FAILED", "EXPIRED", "CANCELLED"] as const) {
      expect(isOrderPaid(status)).toBe(false);
    }
  });

  it("polls only while an unpaid non-utility order is ACTIVE and not expired", () => {
    expect(shouldPollOrderPayment({ status: "ACTIVE", expiredAt: "2026-12-25T14:30:00", origin: "DYNAMIC" }, now)).toBe(true);
    expect(shouldPollOrderPayment({ status: "ACTIVE", expiredAt: null }, now)).toBe(true);
    expect(shouldPollOrderPayment({ status: "ACTIVE", expiredAt: "2026-12-25T13:59:59" }, now)).toBe(false);
    expect(shouldPollOrderPayment({ status: "ACTIVE", expiredAt: "2026-12-25T14:30:00", origin: "UTILITY" }, now)).toBe(false);
    expect(shouldPollOrderPayment({ status: "SUCCESS", expiredAt: "2026-12-25T14:30:00" }, now)).toBe(false);
    expect(shouldPollOrderPayment(null, now)).toBe(false);
  });

  it("identifies paid-but-settling statuses so the table keeps refreshing until SUCCESS", () => {
    for (const status of ["PAYMENT_CONFIRMED", "CREDIT_PENDING", "CREDIT_POSTING", "CREDIT_RECONCILIATION_REQUIRED"] as const) {
      expect(isOrderSettling(status)).toBe(true);
    }
    for (const status of ["PENDING", "ACTIVE", "SUCCESS", "FAILED", "EXPIRED", "CANCELLED"] as const) {
      expect(isOrderSettling(status)).toBe(false);
    }
  });
});
