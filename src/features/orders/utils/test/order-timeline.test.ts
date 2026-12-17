import { describe, expect, it } from "vitest";
import { orderStatusSchema } from "../../schemas/order.schema";
import { ORDER_STEPS, orderNote, orderStepStates } from "../order-timeline";

describe("order progress", () => {
  it("marks earlier steps done and the current one active while waiting for payment", () => {
    expect(orderStepStates("ACTIVE")).toEqual(["done", "current", "upcoming", "upcoming", "upcoming"]);
  });

  it("completes every step once the order succeeded", () => {
    expect(orderStepStates("SUCCESS")).toEqual(Array(ORDER_STEPS.length).fill("done"));
  });

  it("flags the step an order got stuck or failed on", () => {
    expect(orderStepStates("FAILED")[1]).toBe("failed");
  });

  it("treats the retired CREDIT_RECONCILIATION_REQUIRED like CREDIT_POSTING: in progress, not failed", () => {
    expect(orderStepStates("CREDIT_RECONCILIATION_REQUIRED")).toEqual(orderStepStates("CREDIT_POSTING"));
    expect(orderStepStates("CREDIT_RECONCILIATION_REQUIRED")).toEqual(["done", "done", "done", "current", "upcoming"]);
  });

  it("covers every status BE can send", () => {
    for (const status of orderStatusSchema.options) {
      expect(orderStepStates(status)).toHaveLength(ORDER_STEPS.length);
      expect(orderNote(status, false).text).not.toBe("");
    }
  });
});

describe("order note", () => {
  it("tells the merchant to refresh only when the QR of an unpaid order has expired", () => {
    expect(orderNote("ACTIVE", true).tone).toBe("warning");
    expect(orderNote("ACTIVE", false).tone).toBe("info");
  });

  it("gives the retired CREDIT_RECONCILIATION_REQUIRED the same info note as CREDIT_POSTING", () => {
    expect(orderNote("CREDIT_RECONCILIATION_REQUIRED", false)).toEqual(orderNote("CREDIT_POSTING", false));
    expect(orderNote("CREDIT_RECONCILIATION_REQUIRED", false).tone).toBe("info");
  });

  it("says the payment code is still being created for an ACTIVE order whose issuance is PENDING", () => {
    const note = orderNote("ACTIVE", false, "PENDING");
    expect(note.tone).toBe("info");
    expect(note.text).toContain("Đang tạo mã thanh toán");
    expect(note.text).toContain("Làm mới QR");
    // Vắng trường hoặc ISSUED: như cũ.
    expect(orderNote("ACTIVE", false, "ISSUED")).toEqual(orderNote("ACTIVE", false));
    expect(orderNote("ACTIVE", false, null)).toEqual(orderNote("ACTIVE", false));
    // Mã đã quá hạn thì câu "hết hạn, làm mới" thắng, kể cả khi còn đang tạo mã.
    expect(orderNote("ACTIVE", true, "PENDING")).toEqual(orderNote("ACTIVE", true));
  });

  it("tells the merchant to resend the same order code when the bank refused to issue the payment code", () => {
    const note = orderNote("FAILED", false, "FAILED");
    expect(note.tone).toBe("danger");
    expect(note.text).toContain("cùng mã đơn hàng");
    expect(orderNote("FAILED", false)).not.toEqual(note);
  });
});
