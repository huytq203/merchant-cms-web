import { describe, expect, it } from "vitest";
import { orderResponseSchema, orderFormSchema, orderStatusSchema } from "../order.schema";
import { canRefreshQr, isOrderQrExpired, toExpiredAt, toOrderCreateRequest } from "../../utils/order-mapper";

const sample = {
  id: "a1111111-1111-4111-8111-111111111111",
  merchantId: "a2222222-2222-4222-8222-222222222222",
  merchantName: "Cửa hàng",
  merchantCode: "M01",
  subMerchantId: "a3333333-3333-4333-8333-333333333333",
  terminalId: null,
  orderCode: "O01",
  orderDescription: null,
  netAmount: 1000,
  amount: 1000,
  currency: "VND",
  status: "ACTIVE",
  bankCode: "VCB",
  expiredAt: null,
  createdAt: "2026-10-05T10:00:00",
  updatedAt: null,
  virtualAccount: null,
  qrCode: "qr",
  qrCodeImage: null,
  transactionCode: null,
  feeAmount: null,
  paidAt: "2026-10-05T10:05:00",
};

describe("order contract", () => {
  it("parses every field of the merchant portal order", () => {
    expect(orderResponseSchema.parse(sample)).toMatchObject(sample);
  });

  it("parses optional voucher discount fields when BE returns them", () => {
    const withVoucher = {
      ...sample,
      originalFeeAmount: 3300,
      feeDiscountAmount: 2274,
      voucherCode: "GIAMGIA_THUHO",
      voucherTitle: "Giảm phí thu hộ",
    };
    expect(orderResponseSchema.parse(withVoucher)).toMatchObject({
      originalFeeAmount: 3300,
      feeDiscountAmount: 2274,
      voucherCode: "GIAMGIA_THUHO",
      voucherTitle: "Giảm phí thu hộ",
    });
  });

  it("accepts a missing or null paidAt (unpaid order or older BE)", () => {
    const withoutPaidAt: Partial<typeof sample> = { ...sample };
    delete withoutPaidAt.paidAt;
    expect(orderResponseSchema.parse(withoutPaidAt).paidAt).toBeUndefined();
    expect(orderResponseSchema.parse({ ...sample, paidAt: null }).paidAt).toBeNull();
  });

  it("does not expose accounting fields even if BE sends them", () => {
    const parsed = orderResponseSchema.parse({ ...sample, journalId: "a4444444-4444-4444-8444-444444444444", creditFailureReason: "x" });
    expect(parsed).not.toHaveProperty("journalId");
    expect(parsed).not.toHaveProperty("creditFailureReason");
  });

  it("rejects an unknown status", () => {
    expect(orderResponseSchema.safeParse({ ...sample, status: "PAID" }).success).toBe(false);
  });

  it("reads a utility order, whose bank is FLEXPAY, instead of failing the whole list", () => {
    const parsed = orderResponseSchema.parse({ ...sample, origin: "UTILITY", bankCode: "FLEXPAY", acceptedPaymentMethod: "LINKED_BANK" });
    expect(parsed).toMatchObject({ origin: "UTILITY", bankCode: "FLEXPAY" });
  });

  it("allows QR refresh only while the order awaits payment", () => {
    expect(canRefreshQr({ status: "ACTIVE" })).toBe(true);
    expect(canRefreshQr({ status: "ACTIVE", origin: "UTILITY" })).toBe(false);
    for (const status of orderStatusSchema.options.filter((value) => value !== "ACTIVE")) {
      expect(canRefreshQr({ status })).toBe(false);
    }
  });

  it("treats an ACTIVE order past its expiry as having an expired QR", () => {
    const now = new Date("2026-10-05T04:00:00Z");
    // 04:00Z is 11:00 in business time (UTC+7).
    expect(isOrderQrExpired({ status: "ACTIVE", expiredAt: "2026-10-05T12:00:00" }, now)).toBe(false);
    expect(isOrderQrExpired({ status: "ACTIVE", expiredAt: "2026-10-05T10:59:59" }, now)).toBe(true);
    expect(isOrderQrExpired({ status: "ACTIVE", expiredAt: null }, now)).toBe(false);
    expect(isOrderQrExpired({ status: "SUCCESS", expiredAt: "2020-01-01T00:00:00" }, now)).toBe(false);
  });

  it("rejects non-positive, fractional and malformed amounts", () => {
    for (const amount of [0, -5, 10.5, "abc", ""]) {
      expect(orderFormSchema.safeParse({ orderCode: "O", productName: "Cà phê", amount, paymentMethod: "QR" }).success).toBe(false);
    }
    expect(orderFormSchema.safeParse({ orderCode: "O", productName: "Cà phê", amount: "1500000", paymentMethod: "QR" }).success).toBe(true);
  });

  it("omits empty optional strings from the create request", () => {
    const form = orderFormSchema.parse({
      orderCode: "O",
      productName: "Cà phê",
      amount: 1000,
      paymentMethod: "QR",
      orderDescription: " ",
      voucherCode: " ",
      buyerPhone: " ",
    });
    expect(toOrderCreateRequest(form, sample.merchantId)).toEqual({
      merchantId: sample.merchantId,
      orderCode: "O",
      productName: "Cà phê",
      amount: 1000,
      currency: "VND",
      paymentMethod: "QR",
    });
  });

  it("requires buyerPhone when voucherCode is provided and forwards both trimmed", () => {
    const missingPhone = orderFormSchema.safeParse({
      orderCode: "O",
      productName: "Cà phê",
      amount: 1000,
      paymentMethod: "QR",
      voucherCode: "GIAMPHI50",
    });
    expect(missingPhone.success).toBe(false);
    if (!missingPhone.success) {
      expect(missingPhone.error.issues[0]?.path).toEqual(["buyerPhone"]);
    }

    const valid = orderFormSchema.parse({
      orderCode: "O",
      productName: "Cà phê",
      amount: 1000,
      paymentMethod: "QR",
      voucherCode: " GIAMPHI50 ",
      buyerPhone: " 0912345678 ",
    });
    expect(toOrderCreateRequest(valid, sample.merchantId)).toMatchObject({
      voucherCode: "GIAMPHI50",
      buyerPhone: "0912345678",
    });
  });

  it("needs a payment method and never carries a bank (chốt 21/12/2026: merchant không chọn ngân hàng)", () => {
    expect(orderFormSchema.safeParse({ orderCode: "O", productName: "Cà phê", amount: 1000 }).success).toBe(false);
    expect(orderFormSchema.parse({ orderCode: "O", productName: "Cà phê", amount: 1000, paymentMethod: "QR", bankCode: "VPB" })).not.toHaveProperty("bankCode");
  });

  it("converts an expiry choice into a business-time expiredAt", () => {
    const now = new Date("2026-10-05T04:00:00Z");
    const form = orderFormSchema.parse({ orderCode: "O", productName: "Cà phê", amount: 1000, paymentMethod: "QR", expiryMinutes: "60" });
    expect(toOrderCreateRequest(form, sample.merchantId, now)).toMatchObject({ expiredAt: "2026-10-05T12:00:00" });
    expect(toExpiredAt(0, now)).toBeUndefined();
  });
});

describe("issuanceStatus (BE flex.merchant MR !184, 17/12/2026)", () => {
  it("keeps the issuance status BE sends", () => {
    for (const issuanceStatus of ["PENDING", "ISSUED", "FAILED"] as const) {
      expect(orderResponseSchema.parse({ ...sample, issuanceStatus }).issuanceStatus).toBe(issuanceStatus);
    }
  });

  it("accepts a missing or null issuanceStatus from a BE without the field (treated as ISSUED)", () => {
    expect(orderResponseSchema.parse(sample).issuanceStatus).toBeUndefined();
    expect(orderResponseSchema.parse({ ...sample, issuanceStatus: null }).issuanceStatus).toBeNull();
  });

  it("does not reject the whole order for an issuance value it does not know yet", () => {
    const parsed = orderResponseSchema.safeParse({ ...sample, issuanceStatus: "SOMETHING_NEW" });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.issuanceStatus).toBeUndefined();
  });
});

describe("feeBearer and payableAmount (Base 6641061)", () => {
  it("keeps feeBearer and payableAmount sent by BE", () => {
    const sender = orderResponseSchema.parse({ ...sample, amount: 100_000, feeAmount: 660, netAmount: 100_000, feeBearer: "SENDER", payableAmount: 100_660 });
    expect(sender).toMatchObject({ feeBearer: "SENDER", payableAmount: 100_660 });
    const merchant = orderResponseSchema.parse({ ...sample, amount: 100_000, feeAmount: 660, netAmount: 99_340, feeBearer: "MERCHANT", payableAmount: 100_000 });
    expect(merchant).toMatchObject({ feeBearer: "MERCHANT", payableAmount: 100_000 });
  });

  it("accepts missing/null or unknown feeBearer without rejecting the order", () => {
    expect(orderResponseSchema.parse(sample).feeBearer).toBeUndefined();
    expect(orderResponseSchema.parse({ ...sample, feeBearer: null, payableAmount: null })).toMatchObject({ feeBearer: null, payableAmount: null });
    const unknown = orderResponseSchema.safeParse({ ...sample, feeBearer: "BOTH" });
    expect(unknown.success).toBe(true);
    expect(unknown.data?.feeBearer).toBeUndefined();
  });
});

describe("productName (Base 6659361)", () => {
  const form = { orderCode: "O", amount: 1000, paymentMethod: "QR" };

  it("requires a product name of at most 255 characters", () => {
    for (const productName of [undefined, "", "   ", "a".repeat(256)]) {
      const parsed = orderFormSchema.safeParse({ ...form, productName });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues.map((issue) => issue.path[0])).toEqual(["productName"]);
    }
    expect(orderFormSchema.safeParse({ ...form, productName: "a".repeat(255) }).success).toBe(true);
  });

  it("sends the trimmed product name to BE", () => {
    const values = orderFormSchema.parse({ ...form, productName: "  Cà phê sữa đá " });
    expect(toOrderCreateRequest(values, sample.merchantId)).toMatchObject({ productName: "Cà phê sữa đá" });
  });

  it("keeps the product name BE returns and accepts orders without one", () => {
    expect(orderResponseSchema.parse({ ...sample, productName: "Cà phê sữa đá" }).productName).toBe("Cà phê sữa đá");
    expect(orderResponseSchema.parse({ ...sample, productName: null }).productName).toBeNull();
    expect(orderResponseSchema.parse(sample).productName).toBeUndefined();
  });
});
