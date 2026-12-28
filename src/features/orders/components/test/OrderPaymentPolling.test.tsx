// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { mswServer } from "@/test/msw";
import { OrdersContainer } from "../OrdersContainer";
import type { Order } from "../../types/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/order",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const base = "/api/v1/admin/orders";
const subId = "11111111-1111-4111-8111-111111111111";

const makeOrder = (overrides: Partial<Order> = {}): Order => ({
  id: "a1111111-1111-4111-8111-111111111111",
  merchantId: "a2222222-2222-4222-8222-222222222222",
  merchantName: "Cửa hàng",
  merchantCode: "M01",
  subMerchantId: subId,
  subMerchantCode: "MC1-S001",
  subMerchantName: "Halo tech",
  terminalId: null,
  acceptedPaymentMethod: "QR",
  orderCode: "DH261225-0001",
  orderDescription: "Thanh toán đơn hàng",
  amount: 100_000,
  feeAmount: 660,
  netAmount: 100_000,
  feeBearer: "SENDER",
  payableAmount: 100_660,
  currency: "VND",
  status: "ACTIVE",
  bankCode: "VCB",
  expiredAt: "2099-12-31T23:59:59",
  createdAt: "2026-12-25T14:00:00",
  updatedAt: null,
  virtualAccount: null,
  qrCode: "vietqr-payload",
  qrCodeImage: null,
  transactionCode: null,
  paidAt: null,
  ...overrides,
});

function renderOrders() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OrdersContainer
        filter={{ page: 1, pageSize: 10 }}
        abilities={{ canCreate: true, canCancel: true, canRefund: false, canViewRefunds: false, canDispute: false }}
      />
    </QueryClientProvider>,
  );
}

describe("order payment polling and paid modal", () => {
  beforeEach(() => {
    mswServer.use(
      http.get("/api/v1/admin/sub-merchants/choices", () =>
        HttpResponse.json([{ id: subId, code: "MC1-S001", name: "Halo tech", status: "ACTIVE" }]),
      ),
      http.get(`${base}/creation-options`, () =>
        HttpResponse.json({
          defaultBank: "VCB",
          issuingOptions: [{ paymentMethod: "QR", bankCode: "VCB", defaultValidityMinutes: 30, merchantExpiryAllowed: false }],
        }),
      ),
      http.get("/api/v1/admin/terminals", () => HttpResponse.json({ rows: [], total: 0 })),
      http.get("/api/v1/admin/payment-methods/effective", () =>
        HttpResponse.json({ paymentMethods: [{ code: "QR", enabled: true }] }),
      ),
    );
  });

  afterEach(() => cleanup());

  it("opens the payment-success modal automatically when an ACTIVE order being watched becomes PAID", async () => {
    const active = makeOrder();
    const paid = makeOrder({
      status: "SUCCESS",
      transactionCode: "FM261225999",
      paidAt: "2026-12-25T14:05:00",
    });
    let detailCalls = 0;
    let listCalls = 0;

    mswServer.use(
      http.get(base, () => {
        listCalls += 1;
        return HttpResponse.json({ rows: [listCalls > 1 ? paid : active], total: 1 });
      }),
      http.get(`${base}/${active.id}`, () => {
        detailCalls += 1;
        return HttpResponse.json(detailCalls >= 2 ? paid : active);
      }),
    );

    renderOrders();
    await screen.findByText(active.orderCode);
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`Xem chi tiết đơn ${active.orderCode}`) }));

    // Sau nhịp poll 3s, BE trả SUCCESS -> tự chuyển sang modal Thanh toán thành công và làm mới danh sách.
    const heading = await screen.findByRole("heading", { name: "Thanh toán thành công" }, { timeout: 6000 });
    const modal = heading.closest("[role='dialog']") as HTMLElement;
    expect(within(modal).getByText("100.660 vnđ")).toBeInTheDocument();
    expect(within(modal).getByText("FM261225999")).toBeInTheDocument();
    expect(within(modal).queryByTitle(/Mã QR đơn/)).not.toBeInTheDocument();
    await waitFor(() => expect(listCalls).toBeGreaterThanOrEqual(2));

    // Từ modal thành công bấm "Xem chi tiết" phải mở chi tiết đơn mà không bật lại modal thành công.
    await userEvent.click(within(modal).getByRole("button", { name: "Xem chi tiết" }));
    expect(await screen.findByRole("heading", { name: "Chi tiết đơn hàng" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Thanh toán thành công" })).not.toBeInTheDocument();
  }, 12_000);

  it("does not open the payment-success modal when viewing an order that was already paid", async () => {
    const alreadyPaid = makeOrder({ status: "SUCCESS", transactionCode: "FM261225888", paidAt: "2026-12-25T13:00:00" });
    mswServer.use(
      http.get(base, () => HttpResponse.json({ rows: [alreadyPaid], total: 1 })),
      http.get(`${base}/${alreadyPaid.id}`, () => HttpResponse.json(alreadyPaid)),
    );

    renderOrders();
    await screen.findByText(alreadyPaid.orderCode);
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`Xem chi tiết đơn ${alreadyPaid.orderCode}`) }));
    expect(await screen.findByRole("heading", { name: "Chi tiết đơn hàng" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Thanh toán thành công" })).not.toBeInTheDocument();
  });

  it("keeps watching a settling order in the paid modal and refreshes the table when it reaches SUCCESS", async () => {
    const active = makeOrder({ orderCode: "DH261228-3948" });
    const settling = makeOrder({
      orderCode: "DH261228-3948",
      status: "CREDIT_POSTING",
      transactionCode: "FW26B04FI",
      paidAt: "2026-12-28T08:34:00",
    });
    const settled = { ...settling, status: "SUCCESS" as const };
    let detailCalls = 0;

    mswServer.use(
      http.get(base, () => {
        const row = detailCalls >= 3 ? settled : detailCalls >= 2 ? settling : active;
        return HttpResponse.json({ rows: [row], total: 1 });
      }),
      http.get(`${base}/${active.id}`, () => {
        detailCalls += 1;
        if (detailCalls === 1) return HttpResponse.json(active);
        if (detailCalls === 2) return HttpResponse.json(settling);
        return HttpResponse.json(settled);
      }),
    );

    renderOrders();
    await screen.findByText(active.orderCode);
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`Xem chi tiết đơn ${active.orderCode}`) }));

    // Lần poll 2 trả CREDIT_POSTING -> mở modal Thanh toán thành công (bảng tạm hiện "Đang xử lý").
    await screen.findByRole("heading", { name: "Thanh toán thành công" }, { timeout: 6000 });
    // Lần poll 3 (khi modal thành công đang mở) trả SUCCESS -> bảng phía sau tự cập nhật thành "Thành công".
    await waitFor(() => expect(screen.getByText("Thành công")).toBeInTheDocument(), { timeout: 6000 });
  }, 15_000);

  it("reloads the order table on demand when clicking the Làm mới button", async () => {
    const settling = makeOrder({ orderCode: "DH261228-3948", status: "CREDIT_POSTING" });
    const settled = makeOrder({ orderCode: "DH261228-3948", status: "SUCCESS" });
    let listCalls = 0;

    mswServer.use(
      http.get(base, () => {
        listCalls += 1;
        return HttpResponse.json({ rows: [listCalls >= 2 ? settled : settling], total: 1 });
      }),
    );

    renderOrders();
    expect(await screen.findByText("Đang xử lý")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Làm mới" }));
    expect(await screen.findByText("Thành công")).toBeInTheDocument();
    expect(listCalls).toBe(2);
  });
});
