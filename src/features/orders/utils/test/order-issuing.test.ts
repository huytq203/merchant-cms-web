import { describe, expect, it } from "vitest";
import { issuingMethods, systemIssuingOption } from "../order-issuing";

const options = {
  defaultBank: "VCB" as const,
  issuingOptions: [
    { paymentMethod: "QR", bankCode: "VCB" as const, defaultValidityMinutes: 45, merchantExpiryAllowed: false },
    { paymentMethod: "QR", bankCode: "VPB" as const, defaultValidityMinutes: 30, merchantExpiryAllowed: true },
    { paymentMethod: "VIRTUAL_ACCOUNT", bankCode: "VPB" as const, defaultValidityMinutes: 30, merchantExpiryAllowed: true },
  ],
};

describe("issuing banks", () => {
  it("lists the methods some bank can issue, in order", () => {
    expect(issuingMethods(options)).toEqual(["QR", "VIRTUAL_ACCOUNT"]);
    expect(issuingMethods(undefined)).toEqual([]);
  });

  it("follows the bank the server will assign: the system default when it can issue, else the only bank that can", () => {
    expect(systemIssuingOption(options, "QR")?.bankCode).toBe("VCB");
    expect(systemIssuingOption(options, "VIRTUAL_ACCOUNT")?.bankCode).toBe("VPB");
    expect(systemIssuingOption({ ...options, defaultBank: "VPB" }, "QR")?.bankCode).toBe("VPB");
    expect(systemIssuingOption(options, "")).toBeUndefined();
    expect(systemIssuingOption(undefined, "QR")).toBeUndefined();
  });
});
