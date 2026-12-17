import { describe, expect, it } from "vitest";
import {
  paymentMethodLabel,
  annotatePaymentMethodOptions,
  findUnavailableMethod,
  fromEffectivePaymentMethods,
  fromTerminalOverviewMethods,
  UNAVAILABLE_LABEL,
} from "../payment-method-availability";
import type { EffectivePaymentMethod } from "../../schemas";

const subId = "11111111-1111-4111-8111-111111111111";
const masterId = "22222222-2222-4222-8222-222222222222";

const suspendedConfig: EffectivePaymentMethod = {
  masterMerchantId: masterId,
  subMerchantId: subId,
  terminalId: null,
  source: "MASTER",
  configured: true,
  active: false,
  suspendedAt: "MASTER",
  enabledMethods: ["QR", "DOMESTIC_CARD"],
  acceptingMethods: [],
  methodAvailability: [
    {
      method: "QR",
      available: false,
      suspendedAt: "MASTER",
      reason: "Tạm thời không khả dụng do hình thức thanh toán đang bị ngừng ở cấp Master",
    },
    {
      method: "DOMESTIC_CARD",
      available: false,
      suspendedAt: "MASTER",
      reason: "Tạm thời không khả dụng do hình thức thanh toán đang bị ngừng ở cấp Master",
    },
  ],
};

describe("payment method availability helpers (C14)", () => {
  it("dùng nhãn theo SRS §2.6.16 bản 17/12/2026", () => {
    expect(paymentMethodLabel("LINKED_WALLET")).toBe("Ví điện tử");
    expect(paymentMethodLabel("LINKED_BANK")).toBe("Thẻ/tài khoản liên kết");
  });

  it("keeps the full list of methods when suspended and maps Master / Sub-merchant level labels", () => {
    const items = fromEffectivePaymentMethods(suspendedConfig);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      code: "QR",
      label: "QR Code",
      available: false,
      suspendedAt: "MASTER",
      suspendedLevelLabel: "Master",
    });
    expect(items[0]?.reason).toContain(UNAVAILABLE_LABEL);

    const subSuspended = fromTerminalOverviewMethods([
      {
        code: "QR",
        label: "QR Code",
        enabled: true,
        source: "SUB",
        available: false,
        suspendedAt: "SUB",
        unavailableReason: null,
      },
      {
        code: "DOMESTIC_CARD",
        label: "Thẻ nội địa",
        enabled: false,
        source: "SUB",
        available: false,
        suspendedAt: null,
        unavailableReason: null,
      },
    ]);
    expect(subSuspended).toHaveLength(1);
    expect(subSuspended[0]).toMatchObject({
      code: "QR",
      available: false,
      suspendedLevelLabel: "Sub-merchant",
    });
    expect(subSuspended[0]?.reason).toContain("Sub-merchant");
  });

  it("annotates suspended order options without dropping any method", () => {
    const options = [
      { value: "QR", label: "QR Code" },
      { value: "DOMESTIC_CARD", label: "Thẻ nội địa" },
      { value: "LINKED_WALLET", label: "Ví liên kết" },
    ];
    const annotated = annotatePaymentMethodOptions(options, suspendedConfig);
    expect(annotated).toHaveLength(3);
    expect(annotated[0]?.label).toContain(UNAVAILABLE_LABEL);
    expect(annotated[0]?.label).toContain("Master");
    expect(annotated[2]?.label).toBe("Ví liên kết");
  });

  it("finds an unavailable selected method and returns null when available", () => {
    expect(findUnavailableMethod("QR", suspendedConfig)?.suspendedLevelLabel).toBe("Master");
    const activeConfig: EffectivePaymentMethod = {
      ...suspendedConfig,
      active: true,
      suspendedAt: null,
      acceptingMethods: ["QR"],
      methodAvailability: [{ method: "QR", available: true, suspendedAt: null, reason: null }],
    };
    expect(findUnavailableMethod("QR", activeConfig)).toBeNull();
  });
});
