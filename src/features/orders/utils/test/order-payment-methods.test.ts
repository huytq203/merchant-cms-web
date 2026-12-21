import { describe, expect, it } from "vitest";
import type { EffectivePaymentMethod } from "@/features/payment-methods/schemas";
import { creatablePaymentMethods, noCreatableMethodReason, pickPaymentMethod, sourceDescription } from "../order-payment-methods";

const config = (availability: { method: string; available: boolean; reason?: string }[], source: EffectivePaymentMethod["source"] = "MASTER"): EffectivePaymentMethod => ({
  source,
  configured: true,
  active: true,
  enabledMethods: availability.map((entry) => entry.method),
  acceptingMethods: availability.filter((entry) => entry.available).map((entry) => entry.method),
  methodAvailability: availability.map((entry) => ({ method: entry.method, available: entry.available, reason: entry.reason ?? null })),
});

// Phương thức có ngân hàng phát hành được, theo API thông số form (chốt 21/12/2026).
const ISSUING = ["QR", "VIRTUAL_ACCOUNT"];

describe("creatable payment methods", () => {
  it("offers only methods that are on for the scope and that an order can be created with", () => {
    const options = creatablePaymentMethods(config([
      { method: "VIRTUAL_ACCOUNT", available: true },
      { method: "DOMESTIC_CARD", available: true },
      { method: "QR", available: true },
      { method: "LINKED_WALLET", available: false },
    ]), ISSUING);
    expect(options.map((option) => option.value)).toEqual(["QR", "VIRTUAL_ACCOUNT"]);
  });

  it("drops a suspended method", () => {
    const options = creatablePaymentMethods(config([
      { method: "QR", available: false, reason: "Đang ngừng ở cấp Terminal" },
      { method: "VIRTUAL_ACCOUNT", available: true },
    ]), ISSUING);
    expect(options.map((option) => option.value)).toEqual(["VIRTUAL_ACCOUNT"]);
  });

  it("is empty before the configuration is known", () => {
    expect(creatablePaymentMethods(undefined, ISSUING)).toEqual([]);
    // Chưa biết ngân hàng nào phát hành được gì thì cũng chưa có phương thức nào tạo được đơn.
    expect(creatablePaymentMethods(config([{ method: "QR", available: true }]), [])).toEqual([]);
  });
});

describe("pick payment method", () => {
  const both = [{ value: "QR", label: "QR Code" }, { value: "VIRTUAL_ACCOUNT", label: "Tài khoản định danh" }];

  it("keeps the current choice while it is still offered", () => {
    expect(pickPaymentMethod("VIRTUAL_ACCOUNT", both)).toBe("VIRTUAL_ACCOUNT");
  });

  it("falls back to QR, then to the first offered method, when the choice is cleared or gone", () => {
    expect(pickPaymentMethod("", both)).toBe("QR");
    expect(pickPaymentMethod("QR", [both[1]!])).toBe("VIRTUAL_ACCOUNT");
    expect(pickPaymentMethod("QR", [])).toBe("");
  });
});

describe("no creatable method", () => {
  it("quotes why the scope cannot take orders", () => {
    expect(noCreatableMethodReason(config([{ method: "QR", available: false, reason: "QR đang ngừng ở cấp Master" }]), ISSUING))
      .toContain("QR đang ngừng ở cấp Master");
    expect(noCreatableMethodReason(config([{ method: "DOMESTIC_CARD", available: true }]), ISSUING))
      .toMatch(/QR Code.*Tài khoản định danh/);
  });
});

describe("source description", () => {
  it("says which level the methods come from", () => {
    expect(sourceDescription("TERMINAL")).toMatch(/Terminal/);
    expect(sourceDescription("SUB")).toMatch(/Sub-merchant/);
    expect(sourceDescription("MASTER")).toMatch(/Master/);
    expect(sourceDescription(null)).toBeUndefined();
  });
});
