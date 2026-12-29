// @vitest-environment jsdom
/**
 * Đơn đang tạo mã thanh toán (`status = ACTIVE`, `issuanceStatus = PENDING`, BE flex.merchant MR !184, 17/12/2026):
 * đơn chưa có QR/VA nên mọi màn phải nói rõ "Đang tạo mã thanh toán" thay vì vẽ QR rỗng, và hiện nguyên câu BE khi
 * Làm mới QR/hủy bị từ chối "thử lại sau ít phút".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { mswServer } from "@/test/msw";
import { OrdersContainer } from "../OrdersContainer";
import type { Order, OrderListFilter } from "../../types/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/order", useSearchParams: () => new URLSearchParams() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const base = "/api/v1/admin/orders";
const merchantId = "22222222-2222-4222-8222-222222222222";
const subId = "11111111-1111-4111-8111-111111111111";
const filter: OrderListFilter = { page: 1, pageSize: 10 };
const abilities = { canCreate: true, canCancel: true, canRefund: true, canViewRefunds: true, canDispute: true };
const makeOrder = (overrides: Partial<Order>): Order => ({
  id: "33333333-3333-4333-8333-333333333333",
  merchantId,
  orderCode: "INV-1",
  amount: 150000,
  currency: "VND",
  status: "ACTIVE",
  bankCode: "VCB",
  expiredAt: "2999-01-01T00:00:00",
  ...overrides,
});
const pending = makeOrder({ issuanceStatus: "PENDING", qrCode: null, virtualAccount: null });
const PENDING_QR_TEXT = /Đang tạo mã thanh toán, vui lòng bấm Làm mới QR sau ít phút/;

function renderContainer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OrdersContainer filter={filter} abilities={abilities} />
    </QueryClientProvider>,
  );
}

function serve(order: Order) {
  mswServer.use(
    http.get(base, () => HttpResponse.json({ rows: [order], total: 1 })),
    http.get(`${base}/${order.id}`, () => HttpResponse.json(order)),
  );
}

beforeEach(() => {
  serve(pending);
  mswServer.use(
    http.get("/api/v1/admin/sub-merchants/choices", () => HttpResponse.json([
      { id: subId, code: "MC1-S001", name: "Halo tech", status: "ACTIVE", isDefault: true },
    ])),
    http.get("/api/v1/admin/terminals", () => HttpResponse.json({ rows: [], total: 0 })),
    http.get("/api/v1/admin/orders/creation-options", () => HttpResponse.json({
      defaultBank: "VCB",
      issuingOptions: [{ paymentMethod: "QR", bankCode: "VCB", defaultValidityMinutes: 30, merchantExpiryAllowed: false }],
    })),
    http.get("/api/v1/admin/payment-methods", () => HttpResponse.json({
      masterMerchantId: merchantId,
      subMerchantId: subId,
      terminalId: null,
      source: "MASTER",
      configured: true,
      active: true,
      suspendedAt: null,
      enabledMethods: ["QR"],
      acceptingMethods: ["QR"],
      methodAvailability: [{ method: "QR", available: true, suspendedAt: null, reason: null }],
    })),
  );
});
afterEach(() => {
  window.localStorage.clear();
  cleanup();
  vi.restoreAllMocks();
});

describe("order list", () => {
  it("labels an ACTIVE order whose payment code is pending, without changing its status badge", async () => {
    renderContainer();
    const row = (await screen.findByText("INV-1")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Đang tạo mã thanh toán")).toBeInTheDocument();
    expect(within(row).getByText("Chờ thanh toán")).toBeInTheDocument();
  });

  it("shows no extra label when the BE does not send issuanceStatus (older BE = ISSUED)", async () => {
    serve(makeOrder({ qrCode: "qr" }));
    renderContainer();
    await screen.findByText("INV-1");
    expect(screen.queryByText("Đang tạo mã thanh toán")).not.toBeInTheDocument();
  });

  it("opens the QR dialog with a refresh button, not the empty customer screen, for a pending order", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem mã QR đơn INV-1/ }));
    expect(open).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(PENDING_QR_TEXT)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /Làm mới QR/ })).toBeInTheDocument();
    expect(screen.queryByTitle(/Mã QR đơn INV-1/)).not.toBeInTheDocument();
  });

  it("does not announce a new QR when Làm mới QR returns the order still without a payment code", async () => {
    mswServer.use(http.post(`${base}/${pending.id}/refresh-qr`, () => HttpResponse.json(pending)));
    vi.spyOn(window, "open").mockReturnValue(null);
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem mã QR đơn INV-1/ }));
    await userEvent.click(await screen.findByRole("button", { name: /Làm mới QR/ }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenLastCalledWith("Đang tạo mã thanh toán, vui lòng thử lại sau ít phút"),
    );
  });

  it("announces the new QR once Làm mới QR returns an issued payment code", async () => {
    mswServer.use(http.post(`${base}/${pending.id}/refresh-qr`, () =>
      HttpResponse.json({ ...pending, issuanceStatus: "ISSUED", qrCode: "fresh-qr" }),
    ));
    vi.spyOn(window, "open").mockReturnValue(null);
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem mã QR đơn INV-1/ }));
    await userEvent.click(await screen.findByRole("button", { name: /Làm mới QR/ }));
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("Đã làm mới mã QR"));
  });

  it("shows the BE 4326 sentence verbatim when Làm mới QR is refused for now", async () => {
    const text = "Đơn hàng đang được tạo mã thanh toán. Vui lòng thử lại Làm mới QR sau ít phút";
    mswServer.use(http.post(`${base}/${pending.id}/refresh-qr`, () => HttpResponse.json({ message: text }, { status: 409 })));
    vi.spyOn(window, "open").mockReturnValue(null);
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem mã QR đơn INV-1/ }));
    await userEvent.click(await screen.findByRole("button", { name: /Làm mới QR/ }));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("shows the BE 4323 sentence verbatim when cancelling an order whose payment code is still being created", async () => {
    const text = "Đơn hàng đang được tạo mã thanh toán, vui lòng thử lại sau ít phút";
    mswServer.use(http.post(`${base}/${pending.id}/cancel`, () =>
      HttpResponse.json({ message: text, code: "ORDER_NOT_CANCELLABLE" }, { status: 409 }),
    ));
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Hủy đơn INV-1/ }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(await within(dialog).findByRole("button", { name: "Hủy đơn" }));
    expect(await within(dialog).findByText(text)).toBeInTheDocument();
  });
});

describe("order detail", () => {
  it("explains that the payment code is being created and draws no QR", async () => {
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
    expect(await screen.findByText(PENDING_QR_TEXT)).toBeInTheDocument();
    expect(screen.getAllByText(/Đang tạo mã thanh toán/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Làm mới QR/ })).toBeInTheDocument();
    expect(screen.queryByTitle(/Mã QR đơn INV-1/)).not.toBeInTheDocument();
  });

  it("tells the merchant to resend the same order code after the bank refused to issue", async () => {
    serve(makeOrder({ status: "FAILED", issuanceStatus: "FAILED" }));
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
    expect(await screen.findByText(/cùng mã đơn hàng/)).toBeInTheDocument();
  });
});

describe("after creating an order", () => {
  async function createOrder() {
    await userEvent.click(screen.getByRole("button", { name: /Tạo đơn hàng/ }));
    const dialog = await screen.findByRole("dialog");
    // Chốt 18/12/2026: chọn Sub trước; ngân hàng tự chọn Vietcombank (mặc định hệ thống, 21/12/2026).
    await userEvent.click(within(dialog).getByRole("combobox", { name: /Sub-merchant/ }));
    await userEvent.click(await screen.findByRole("option", { name: /MC1-S001/ }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Mã đơn hàng/ }), "INV-1");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Số tiền/ }), "150000");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Hàng hóa/ }), "Cà phê sữa đá");
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    return dialog;
  }

  it("shows that the payment code is being created instead of an empty QR, then opens the detail", async () => {
    mswServer.use(http.post(base, () => HttpResponse.json(pending, { status: 201 })));
    renderContainer();
    const dialog = await createOrder();
    expect(await within(dialog).findByText(PENDING_QR_TEXT)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Đưa mã QR này cho khách/)).not.toBeInTheDocument();
    expect(screen.queryByTitle(/Mã QR đơn INV-1/)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Xem chi tiết" }));
    await waitFor(() => expect(screen.getByText("Chi tiết đơn hàng")).toBeInTheDocument());
  });

  it("shows the BE 4310 sentence verbatim when the previous attempt is still being processed", async () => {
    const text = "Đơn hàng đang được xử lý mã thanh toán, vui lòng tra cứu lại sau ít phút";
    mswServer.use(http.post(base, () => HttpResponse.json({ message: text }, { status: 400 })));
    renderContainer();
    const dialog = await createOrder();
    expect(await within(dialog).findByText(text)).toBeInTheDocument();
  });
});
