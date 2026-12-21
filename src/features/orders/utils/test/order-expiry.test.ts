import { describe, expect, it } from "vitest";
import { expiryOptions, fixedExpiryText, orderExpiresAt, submittedExpiryMinutes } from "../order-expiry";

const now = new Date("2026-12-21T03:00:00Z");
const minutesLater = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
// QR Vietcombank: hạn cố định; VPBank: giữ hạn merchant chọn (chốt 21/12/2026).
const vcbQr = { paymentMethod: "QR", bankCode: "VCB", defaultValidityMinutes: 45, merchantExpiryAllowed: false } as const;
const vpbQr = { paymentMethod: "QR", bankCode: "VPB", defaultValidityMinutes: 30, merchantExpiryAllowed: true } as const;

describe("order expiry", () => {
  it("dates a fixed-lifetime QR by the bank lifetime, whatever expiry was picked before", () => {
    expect(orderExpiresAt(vcbQr, "720", now)).toEqual(minutesLater(45));
    expect(orderExpiresAt(vcbQr, "0", now)).toEqual(minutesLater(45));
  });

  it("dates a bank that keeps the merchant expiry by the choice, or by the default it really gets", () => {
    expect(orderExpiresAt(vpbQr, "720", now)).toEqual(minutesLater(720));
    expect(orderExpiresAt(vpbQr, "0", now)).toEqual(minutesLater(30));
  });

  it("shows no expiry before the method and bank are known", () => {
    expect(orderExpiresAt(undefined, "720", now)).toBeNull();
  });

  it("never sends an expiry the bank would ignore, so an earlier choice does not leak", () => {
    expect(submittedExpiryMinutes(vcbQr, "720")).toBe("0");
    expect(submittedExpiryMinutes(vpbQr, "720")).toBe("720");
  });

  it("names the default expiry by its real length instead of 'no expiry'", () => {
    expect(expiryOptions(vpbQr)[0]).toEqual({ value: "0", label: "Mặc định (30 phút)" });
    expect(expiryOptions(undefined)[0]).toEqual({ value: "0", label: "Mặc định" });
    expect(expiryOptions(vpbQr).map((option) => option.label)).not.toContain("Không hết hạn");
  });

  it("states the fixed QR lifetime without naming the bank", () => {
    expect(fixedExpiryText(vcbQr)).toBe("45 phút, theo thời hạn của mã QR");
    expect(fixedExpiryText(vpbQr)).toBeUndefined();
  });
});
