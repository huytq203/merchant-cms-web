// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PaymentMethodAvailabilityList } from "../PaymentMethodAvailabilityList";

afterEach(cleanup);

describe("PaymentMethodAvailabilityList (C14)", () => {
  it("keeps every method visible and labels suspended ones with Tạm thời không khả dụng and level", () => {
    render(
      <PaymentMethodAvailabilityList
        items={[
          {
            code: "QR",
            label: "QR Code",
            available: false,
            suspendedAt: "SUB",
            suspendedLevelLabel: "Sub-merchant",
            reason: "Tạm thời không khả dụng do hình thức thanh toán đang bị ngừng ở cấp Sub-merchant",
          },
          {
            code: "DOMESTIC_CARD",
            label: "Thẻ nội địa",
            available: true,
            suspendedAt: null,
            suspendedLevelLabel: null,
            reason: null,
          },
        ]}
      />,
    );

    expect(screen.getByText("QR Code")).toBeInTheDocument();
    expect(screen.getByText("Thẻ nội địa")).toBeInTheDocument();
    expect(screen.getByText("Tạm thời không khả dụng")).toBeInTheDocument();
    expect(screen.getByText("Ngừng ở cấp Sub-merchant")).toBeInTheDocument();
    expect(screen.getByText("Khả dụng")).toBeInTheDocument();
    expect(
      screen.getByText("Tạm thời không khả dụng do hình thức thanh toán đang bị ngừng ở cấp Sub-merchant"),
    ).toBeInTheDocument();
  });

  it("shows empty copy when no payment methods are configured", () => {
    render(<PaymentMethodAvailabilityList items={[]} />);
    expect(screen.getByText("Chưa cấu hình phương thức thanh toán.")).toBeInTheDocument();
  });
});
