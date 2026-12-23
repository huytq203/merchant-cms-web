// @vitest-environment jsdom
/**
 * Đơn dịch vụ tiện ích (`origin = UTILITY`, Base 6625124): FlexPay tự mở và tự chốt theo kết quả giao hàng của đối tác,
 * không có mã QR. Merchant chỉ xem; hủy, làm mới QR và hoàn tiền đều bị BE từ chối nên không được hiện.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { mswServer } from "@/test/msw";
import { OrdersContainer } from "../OrdersContainer";
import type { Order, OrderListFilter } from "../../types/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/order", useSearchParams: () => new URLSearchParams() }));

const base = "/api/v1/admin/orders";
const filter: OrderListFilter = { page: 1, pageSize: 10 };
const abilities = { canCreate: true, canCancel: true, canRefund: true, canViewRefunds: true, canDispute: true };
const utility = (overrides: Partial<Order>): Order => ({
  id: "33333333-3333-4333-8333-333333333333",
  merchantId: "22222222-2222-4222-8222-222222222222",
  orderCode: "UTIL-1",
  amount: 50000,
  currency: "VND",
  status: "ACTIVE",
  origin: "UTILITY",
  bankCode: "FLEXPAY",
  acceptedPaymentMethod: "LINKED_BANK",
  expiredAt: "2000-01-01T00:00:00",
  ...overrides,
});

async function renderOrder(order: Order) {
  mswServer.use(
    http.get(base, () => HttpResponse.json({ rows: [order], total: 1 })),
    http.get(`${base}/${order.id}`, () => HttpResponse.json(order)),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <OrdersContainer filter={filter} abilities={abilities} />
    </QueryClientProvider>,
  );
  await screen.findByText(order.orderCode);
  return userEvent.setup();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("utility orders", () => {
  it("offers neither QR nor cancel while waiting for the partner, and says nothing is needed", async () => {
    const user = await renderOrder(utility({ issuanceStatus: "PENDING" }));
    expect(screen.queryByRole("button", { name: "Xem mã QR đơn UTIL-1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hủy đơn UTIL-1" })).not.toBeInTheDocument();

    expect(screen.getByText("Chờ giao hàng")).toBeInTheDocument();
    expect(screen.queryByText("Đang tạo mã thanh toán")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Xem chi tiết đơn UTIL-1" }));
    expect(await screen.findByText(/Giao dịch dịch vụ tiện ích đang xử lý/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hủy đơn" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Làm mới QR/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Mã QR/)).not.toBeInTheDocument();
  });

  it("does not offer a refund once delivered but still allows a dispute", async () => {
    const user = await renderOrder(utility({ status: "SUCCESS", transactionCode: "FW1" }));
    expect(screen.queryByRole("button", { name: "Hoàn tiền đơn UTIL-1" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Khiếu nại đơn UTIL-1" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Xem chi tiết đơn UTIL-1" }));
    expect(await screen.findByText("Dịch vụ tiện ích")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hoàn tiền" })).not.toBeInTheDocument();
  });

  it("keeps every action for an order from a BE that does not send origin", async () => {
    await renderOrder(utility({ origin: undefined, expiredAt: null, qrCode: "qr" }));
    expect(screen.getByRole("button", { name: "Xem mã QR đơn UTIL-1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hủy đơn UTIL-1" })).toBeInTheDocument();
  });
});
