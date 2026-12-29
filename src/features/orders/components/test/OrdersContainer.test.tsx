// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { mswServer } from "@/test/msw";
import { OrdersContainer } from "../OrdersContainer";
import type { Order, OrderListFilter } from "../../types/types";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/order", useSearchParams: () => new URLSearchParams() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const base = "/api/v1/admin/orders";
const merchantId = "22222222-2222-4222-8222-222222222222";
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
const activeOrder = makeOrder({ qrCode: "qr-payload" });

function renderContainer(props: Partial<{ abilities: typeof abilities }> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OrdersContainer filter={filter} abilities={props.abilities ?? abilities} />
    </QueryClientProvider>,
  );
}

function listReturns(rows: Order[]) {
  mswServer.use(http.get(base, () => HttpResponse.json({ rows, total: rows.length })));
}

beforeEach(() => {
  listReturns([activeOrder]);
  mswServer.use(http.get(`${base}/${activeOrder.id}`, () => HttpResponse.json(activeOrder)));
  // Every Merchant has at least its default Sub-merchant; the form still makes the user pick it (18/12/2026).
  mswServer.use(http.get("/api/v1/admin/sub-merchants/choices", () => HttpResponse.json([
    { id: "11111111-1111-4111-8111-111111111111", code: "MC1-S001", name: "Halo tech", status: "ACTIVE", isDefault: true },
  ])));
  mswServer.use(http.get("/api/v1/admin/terminals", () => HttpResponse.json({ rows: [], total: 0 })));
  // QR qua Vietcombank (hạn cố định 45 phút) hoặc VPBank (giữ hạn chọn); Tài khoản định danh chỉ VPBank (21/12/2026).
  mswServer.use(http.get(`${base}/creation-options`, () => HttpResponse.json({
    defaultBank: "VCB",
    issuingOptions: [
      { paymentMethod: "QR", bankCode: "VCB", defaultValidityMinutes: 45, merchantExpiryAllowed: false },
      { paymentMethod: "QR", bankCode: "VPB", defaultValidityMinutes: 30, merchantExpiryAllowed: true },
      { paymentMethod: "VIRTUAL_ACCOUNT", bankCode: "VPB", defaultValidityMinutes: 30, merchantExpiryAllowed: true },
    ],
  })));
  mswServer.use(http.get("/api/v1/admin/payment-methods", () => HttpResponse.json({
    masterMerchantId: merchantId,
    subMerchantId: "11111111-1111-4111-8111-111111111111",
    terminalId: null,
    source: "MASTER",
    configured: true,
    active: true,
    suspendedAt: null,
    enabledMethods: ["QR", "DOMESTIC_CARD"],
    acceptingMethods: ["QR", "DOMESTIC_CARD"],
    methodAvailability: [
      { method: "QR", available: true, suspendedAt: null, reason: null },
      { method: "DOMESTIC_CARD", available: true, suspendedAt: null, reason: null },
    ],
  })));
});
type Availability = { method: string; available: boolean; suspendedAt?: string | null; reason?: string | null };

/** Cấu hình PTTT hiệu lực (`GET /payment-methods`) cho một phạm vi. */
function effective(availability: Availability[], source = "MASTER") {
  return {
    masterMerchantId: merchantId,
    subMerchantId: null,
    terminalId: null,
    source,
    configured: true,
    active: availability.some((entry) => entry.available),
    suspendedAt: null,
    enabledMethods: availability.map((entry) => entry.method),
    acceptingMethods: availability.filter((entry) => entry.available).map((entry) => entry.method),
    methodAvailability: availability.map((entry) => ({ suspendedAt: null, reason: null, ...entry })),
  };
}

afterEach(() => {
  window.localStorage.clear();
  cleanup();
  vi.clearAllMocks();
});

async function chooseOption(scope: HTMLElement, field: RegExp, name: RegExp) {
  await userEvent.click(within(scope).getByRole("combobox", { name: field }));
  await userEvent.click(await screen.findByRole("option", { name }));
}

/** Chốt 18/12/2026: form không chọn sẵn Sub, người dùng phải chọn Sub trước mới điền được phần còn lại. */
async function openFormWithSub(sub: RegExp = /Halo tech/) {
  await userEvent.click(screen.getByRole("button", { name: /Tạo đơn hàng/ }));
  const dialog = await screen.findByRole("dialog");
  await chooseOption(dialog, /Sub-merchant/, sub);
  return dialog;
}

async function fillValidForm() {
  const dialog = await openFormWithSub();
  await userEvent.type(within(dialog).getByRole("textbox", { name: /Mã đơn hàng/ }), "INV-9");
  await userEvent.type(within(dialog).getByRole("textbox", { name: /Số tiền/ }), "250000");
  await userEvent.type(within(dialog).getByRole("textbox", { name: /Hàng hóa/ }), "Cà phê sữa đá");
  return dialog;
}

describe("orders container states", () => {
  it("shows loading, error, empty and data states", async () => {
    mswServer.use(http.get(base, () => new Promise(() => {})));
    const loading = renderContainer();
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    loading.unmount();
    mswServer.use(http.get(base, () => HttpResponse.json({ message: "Không tải được" }, { status: 500 })));
    const error = renderContainer();
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tải được");
    error.unmount();
    listReturns([]);
    const empty = renderContainer();
    expect(await screen.findByText("Không có đơn hàng")).toBeInTheDocument();
    empty.unmount();
    listReturns([activeOrder]);
    renderContainer();
    expect(await screen.findByText("INV-1")).toBeInTheDocument();
  });

  it("hides the create button without CREATE_ORDER", async () => {
    renderContainer({ abilities: { ...abilities, canCreate: false } });
    await screen.findByText("INV-1");
    expect(screen.queryByRole("button", { name: /Tạo đơn hàng/ })).not.toBeInTheDocument();
  });
});

describe("create order modal", () => {
  it("blocks a zero amount without calling the server", async () => {
    const posted = vi.fn();
    mswServer.use(http.post(base, () => {
      posted();
      return HttpResponse.json(activeOrder, { status: 201 });
    }));
    renderContainer();
    const dialog = await fillValidForm();
    const amount = within(dialog).getByRole("textbox", { name: /Số tiền/ });
    await userEvent.clear(amount);
    await userEvent.type(amount, "0");
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    expect(await within(dialog).findByText("Số tiền phải lớn hơn 0")).toBeInTheDocument();
    expect(posted).not.toHaveBeenCalled();
  });

  it("posts the form once even when submitted twice, then shows the QR", async () => {
    const bodies: unknown[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      await new Promise((resolve) => setTimeout(resolve, 50));
      return HttpResponse.json(makeOrder({ orderCode: "INV-9", qrCode: "new-qr" }), { status: 201 });
    }));
    mswServer.use(http.get(`${base}/${activeOrder.id}`, () => HttpResponse.json(makeOrder({ orderCode: "INV-9", qrCode: "new-qr" }))));
    renderContainer();
    const dialog = await fillValidForm();
    await userEvent.dblClick(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    await waitFor(() => expect(screen.getByTitle(/Mã QR đơn INV-9/)).toBeInTheDocument());
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ orderCode: "INV-9", productName: "Cà phê sữa đá", amount: 250000, paymentMethod: "QR" });
    // Merchant không chọn ngân hàng nhận tiền: BE gán theo phương thức (chốt 21/12/2026).
    expect(bodies[0]).not.toHaveProperty("bankCode");
  });

  it("shows a BE field error on its field and keeps the modal open", async () => {
    mswServer.use(http.post(base, () =>
      HttpResponse.json({ message: "Dữ liệu không hợp lệ", details: { amount: "Vượt hạn mức giao dịch" } }, { status: 400 }),
    ));
    renderContainer();
    const dialog = await fillValidForm();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    expect(await within(dialog).findByText("Vượt hạn mức giao dịch")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("does not treat a failed payment-method load as 'no method' and blocks creating", async () => {
    mswServer.use(http.get("/api/v1/admin/payment-methods", () => HttpResponse.json({ message: "Lỗi" }, { status: 500 })));
    renderContainer();
    const dialog = await openFormWithSub();
    // Hook thử lại một lần (cách ~1 giây) trước khi báo lỗi.
    expect(await within(dialog).findByText(/Không tải được phương thức thanh toán/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tạo đơn hàng" })).toBeDisabled();
  });

  it("blocks creating when the Sub-merchant has no method an order can be created with, and says why", async () => {
    const suspendedReason = "Tạm thời không khả dụng do hình thức thanh toán đang bị ngừng ở cấp Master";
    const posts = vi.fn();
    mswServer.use(
      http.get("/api/v1/admin/payment-methods", () => HttpResponse.json(effective([
        { method: "QR", available: false, suspendedAt: "MASTER", reason: suspendedReason },
      ]))),
      http.post(base, () => {
        posts();
        return HttpResponse.json(activeOrder, { status: 201 });
      }),
    );
    renderContainer();
    const dialog = await openFormWithSub();
    expect(await within(dialog).findByText(new RegExp(suspendedReason))).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tạo đơn hàng" })).toBeDisabled();
    expect(posts).not.toHaveBeenCalled();
  });
});

describe("order actions by status", () => {
  it.each(["SUCCESS", "EXPIRED", "CANCELLED"] as const)("offers no QR action for a %s order", async (status) => {
    listReturns([makeOrder({ status })]);
    renderContainer();
    await screen.findByText("INV-1");
    expect(screen.getByRole("button", { name: /Xem chi tiết đơn INV-1/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xác nhận thanh toán/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xem mã QR/ })).not.toBeInTheDocument();
  });

  it("offers no manual payment confirmation even for an ACTIVE order", async () => {
    renderContainer();
    await screen.findByText("INV-1");
    expect(screen.getByRole("button", { name: /Xem mã QR đơn INV-1/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xác nhận thanh toán/ })).not.toBeInTheDocument();
  });

  it("opens the customer-facing QR screen in a new tab from \"Xem mã QR\", even without CREATE_ORDER", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderContainer({ abilities: { ...abilities, canCreate: false } });
    await userEvent.click(await screen.findByRole("button", { name: /Xem mã QR đơn INV-1/ }));
    expect(open).toHaveBeenLastCalledWith(`/customer-display/order/${activeOrder.id}`, "_blank", "noopener");
    // Không còn hộp QR riêng hay nút "Hiển thị cho khách" cho mã còn hạn.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hiển thị cho khách/ })).not.toBeInTheDocument();
  });

  it("hides an expired QR and shows the new one after refreshing", async () => {
    const expired = makeOrder({ expiredAt: "2000-01-01T00:00:00", qrCode: "old-qr" });
    listReturns([expired]);
    mswServer.use(http.get(`${base}/${expired.id}`, () => HttpResponse.json(expired)));
    mswServer.use(http.post(`${base}/${expired.id}/refresh-qr`, () =>
      HttpResponse.json({ ...expired, qrCode: "fresh-qr" }),
    ));
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    open.mockClear();
    renderContainer();
    // Mã đã hết hạn: "Xem mã QR" mở hộp có nút "Làm mới QR" thay cho màn của khách.
    await userEvent.click(await screen.findByRole("button", { name: /Xem mã QR đơn INV-1/ }));
    expect(open).not.toHaveBeenCalled();
    const refresh = await screen.findByRole("button", { name: /Làm mới QR/ });
    expect(screen.queryByTitle(/Mã QR đơn INV-1/)).not.toBeInTheDocument();
    await userEvent.click(refresh);
    await waitFor(() => expect(screen.getByTitle(/Mã QR đơn INV-1/)).toBeInTheDocument());
  });
});

describe("create order flow", () => {
  const subId = "11111111-1111-4111-8111-111111111111";
  const terminalId = "55555555-5555-4555-8555-555555555555";

  const otherSubId = "66666666-6666-4666-8666-666666666666";
  type TerminalStub = { id: string; tid: string; name: string; subMerchantId: string };

  function sellerHas(terminals: TerminalStub[], onTerminalQuery?: (url: URL) => void) {
    mswServer.use(
      http.get("/api/v1/admin/sub-merchants/choices", () => HttpResponse.json([
        { id: subId, code: "MC1-S001", name: "Halo tech", status: "ACTIVE", isDefault: true },
      ])),
      http.get("/api/v1/admin/terminals", ({ request }) => {
        onTerminalQuery?.(new URL(request.url));
        return HttpResponse.json({ rows: terminals, total: terminals.length });
      }),
    );
  }

  it("asks only for the Terminals of the chosen Sub-merchant and never offers another Sub's Terminal", async () => {
    // A BE that ignores the Sub filter still returns every Terminal of the Merchant; the form must not offer them.
    const queries: URL[] = [];
    sellerHas([
      { id: terminalId, tid: "TML000001", name: "Quầy 1", subMerchantId: subId },
      { id: "77777777-7777-4777-8777-777777777777", tid: "TML000068", name: "Quầy Sub khác", subMerchantId: otherSubId },
    ], (url) => queries.push(url));
    renderContainer();
    const dialog = await openFormWithSub();
    await userEvent.click(within(dialog).getByRole("combobox", { name: /Terminal/ }));
    expect(await screen.findByRole("option", { name: /TML000001/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /TML000068/ })).not.toBeInTheDocument();
    expect(queries.at(-1)?.searchParams.get("subMerchantId")).toBe(subId);
  });

  it("keeps every other field grey and disabled until a Sub-merchant is chosen, even with a default Sub", async () => {
    renderContainer();
    await userEvent.click(screen.getByRole("button", { name: /Tạo đơn hàng/ }));
    const dialog = await screen.findByRole("dialog");
    // Chốt 18/12/2026: không chọn sẵn Sub mặc định.
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toBeEnabled();
    // Chốt 21/12/2026: không có ô "Ngân hàng nhận tiền" (thuộc cấu hình Admin, merchant không chọn).
    expect(within(dialog).queryByRole("combobox", { name: /Ngân hàng/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: /Terminal/ })).toBeDisabled();
    expect(within(dialog).getByRole("combobox", { name: /Phương thức thanh toán/ })).toBeDisabled();
    expect(within(dialog).getByRole("textbox", { name: /Mã đơn hàng/ })).toBeDisabled();
    expect(within(dialog).getByRole("textbox", { name: /Số tiền/ })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Tạo đơn hàng" })).toBeDisabled();

    await userEvent.hover(within(dialog).getByRole("group", { name: /Thông tin đơn hàng/ }));
    expect(await screen.findByRole("tooltip", {}, { timeout: 2000 })).toHaveTextContent("Vui lòng chọn Sub-merchant trước");

    await chooseOption(dialog, /Sub-merchant/, /Halo tech/);
    expect(within(dialog).getByRole("textbox", { name: /Mã đơn hàng/ })).toBeEnabled();
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: /Phương thức thanh toán/ })).toBeEnabled());
  });

  it("offers only the methods on for the Sub-merchant that an order can be created with, and picks QR", async () => {
    mswServer.use(http.get("/api/v1/admin/payment-methods", () => HttpResponse.json(effective([
      { method: "QR", available: true },
      { method: "DOMESTIC_CARD", available: true },
      { method: "VIRTUAL_ACCOUNT", available: true },
      { method: "LINKED_WALLET", available: false, suspendedAt: "SUB", reason: "Đang ngừng" },
    ], "SUB"))));
    renderContainer();
    const dialog = await openFormWithSub();
    const method = within(dialog).getByRole("combobox", { name: /Phương thức thanh toán/ });
    await waitFor(() => expect(method).toHaveTextContent("QR Code"));
    await userEvent.click(method);
    const offered = (await screen.findAllByRole("option")).map((option) => option.textContent);
    expect(offered).toEqual(["QR Code", "Tài khoản định danh"]);
  });

  it("refills the payment method from the Terminal's configuration and clears it when the Sub-merchant changes", async () => {
    mswServer.use(
      http.get("/api/v1/admin/sub-merchants/choices", () => HttpResponse.json([
        { id: subId, code: "MC1-S001", name: "Halo tech", status: "ACTIVE", isDefault: true },
        { id: otherSubId, code: "MC1-S002", name: "Halo shop", status: "ACTIVE", isDefault: false },
      ])),
      http.get("/api/v1/admin/terminals", ({ request }) => {
        const sub = new URL(request.url).searchParams.get("subMerchantId");
        const rows = sub === subId ? [{ id: terminalId, tid: "TML000001", name: "Quầy 1", subMerchantId: subId }] : [];
        return HttpResponse.json({ rows, total: rows.length });
      }),
      // Terminal chỉ bật Tài khoản định danh (cấu hình riêng); Sub kế thừa QR + VA của Master.
      http.get("/api/v1/admin/payment-methods", ({ request }) => {
        const terminal = new URL(request.url).searchParams.get("terminalId");
        return HttpResponse.json(terminal
          ? effective([{ method: "VIRTUAL_ACCOUNT", available: true }], "TERMINAL")
          : effective([{ method: "QR", available: true }, { method: "VIRTUAL_ACCOUNT", available: true }]));
      }),
    );
    const bodies: unknown[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(makeOrder({ orderCode: "INV-9", qrCode: "new-qr" }), { status: 201 });
    }));
    renderContainer();
    const dialog = await fillValidForm();
    const method = within(dialog).getByRole("combobox", { name: /Phương thức thanh toán/ });
    await waitFor(() => expect(method).toHaveTextContent("QR Code"));

    await chooseOption(dialog, /Terminal/, /TML000001/);
    await waitFor(() => expect(method).toHaveTextContent("Tài khoản định danh"));
    expect(within(dialog).getByText("Theo cấu hình riêng của Terminal.")).toBeInTheDocument();

    await chooseOption(dialog, /Sub-merchant/, /Halo shop/);
    expect(within(dialog).getByRole("combobox", { name: /Terminal/ })).not.toHaveTextContent("TML000001");
    await waitFor(() => expect(method).toHaveTextContent("QR Code"));

    await chooseOption(dialog, /Sub-merchant/, /Halo tech/);
    await chooseOption(dialog, /Terminal/, /TML000001/);
    await waitFor(() => expect(method).toHaveTextContent("Tài khoản định danh"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    await screen.findByTitle(/Mã QR đơn INV-9/);
    expect(bodies[0]).toMatchObject({ subMerchantId: subId, terminalId, paymentMethod: "VIRTUAL_ACCOUNT" });
  });

  it("shows the fixed QR lifetime instead of an expiry choice, and lets a virtual account choose", async () => {
    mswServer.use(http.get("/api/v1/admin/payment-methods", () => HttpResponse.json(effective([
      { method: "QR", available: true },
      { method: "VIRTUAL_ACCOUNT", available: true },
    ]))));
    const bodies: unknown[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(makeOrder({ orderCode: "INV-9", qrCode: "new-qr" }), { status: 201 });
    }));
    renderContainer();
    const dialog = await fillValidForm();
    const method = within(dialog).getByRole("combobox", { name: /Phương thức thanh toán/ });
    await waitFor(() => expect(method).toHaveTextContent("QR Code"));
    // Chốt 21/12/2026: hạn QR hiển thị theo thời gian sống mã QR của ngân hàng, merchant không chọn.
    expect(await within(dialog).findByText("45 phút, theo thời hạn của mã QR")).toBeInTheDocument();
    expect(within(dialog).queryByRole("combobox", { name: /Hết hạn sau/ })).not.toBeInTheDocument();

    await chooseOption(dialog, /Phương thức thanh toán/, /Tài khoản định danh/);
    await chooseOption(dialog, /Hết hạn sau/, /12 giờ/);
    await chooseOption(dialog, /Phương thức thanh toán/, /QR Code/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    await screen.findByTitle(/Mã QR đơn INV-9/);
    expect(bodies[0]).toMatchObject({ paymentMethod: "QR" });
    expect(bodies[0]).not.toHaveProperty("expiredAt");
  });

  it("blocks creating when the creatable methods cannot be loaded, instead of guessing", async () => {
    mswServer.use(http.get(`${base}/creation-options`, () => HttpResponse.json({ message: "Lỗi" }, { status: 500 })));
    renderContainer();
    const dialog = await openFormWithSub();
    expect(await within(dialog).findByText(/Không tải được danh sách phương thức tạo được đơn/, {}, { timeout: 5000 }))
      .toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tạo đơn hàng" })).toBeDisabled();
  });

  it("shows the expiry of the existing order when the code is already used by an unpaid one", async () => {
    const existing = makeOrder({ orderCode: "INV-9", expiredAt: "2999-01-01T00:00:00" });
    mswServer.use(http.get(base, ({ request }) => {
      const code = new URL(request.url).searchParams.get("orderCode");
      return HttpResponse.json(code ? { rows: [existing], total: 1 } : { rows: [activeOrder], total: 1 });
    }));
    renderContainer();
    const dialog = await fillValidForm();
    await userEvent.tab();
    expect(await within(dialog).findByText(/mở lại chính đơn/)).toBeInTheDocument();
    // Hạn đơn cũ (01/01/2999 giờ VN) — ngày hiển thị theo múi giờ máy chạy test nên chấp nhận cả 31/12/2998.
    expect(within(dialog).getByText(/\/(2998|2999) /)).toBeInTheDocument();
  });

  it("says the duplicate-code check failed instead of treating the code as new", async () => {
    mswServer.use(http.get(base, ({ request }) => {
      const code = new URL(request.url).searchParams.get("orderCode");
      return code ? HttpResponse.json({ message: "Lỗi" }, { status: 500 }) : HttpResponse.json({ rows: [activeOrder], total: 1 });
    }));
    renderContainer();
    const dialog = await fillValidForm();
    await userEvent.tab();
    expect(await within(dialog).findByText(/Không kiểm tra được mã đơn trùng/, {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("names the default expiry of a virtual account by its real length", async () => {
    mswServer.use(http.get("/api/v1/admin/payment-methods", () => HttpResponse.json(effective([
      { method: "VIRTUAL_ACCOUNT", available: true },
    ]))));
    renderContainer();
    const dialog = await openFormWithSub();
    const expiry = await within(dialog).findByRole("combobox", { name: /Hết hạn sau/ });
    await waitFor(() => expect(expiry).toHaveTextContent("Mặc định (30 phút)"));
  });

  it("offers the Terminals of the chosen Sub-merchant and sends the chosen one", async () => {
    sellerHas([{ id: terminalId, tid: "TML000001", name: "Quầy 1", subMerchantId: subId }]);
    const bodies: unknown[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(makeOrder({ orderCode: "INV-9", qrCode: "new-qr" }), { status: 201 });
    }));
    renderContainer();
    const dialog = await fillValidForm();
    await chooseOption(dialog, /Terminal/, /TML000001/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    await screen.findByTitle(/Mã QR đơn INV-9/);
    // The Sub the Terminal belongs to goes with it, so BE never pairs it with another Sub.
    expect(bodies[0]).toMatchObject({ terminalId, subMerchantId: subId });
  });

  it("groups the amount with thousand separators while keeping the digits", async () => {
    renderContainer();
    const dialog = await openFormWithSub();
    const amount = within(dialog).getByRole("textbox", { name: /Số tiền/ });
    await userEvent.type(amount, "1500000");
    expect(amount).toHaveValue("1.500.000");
  });

  it("fills a generated order code on request", async () => {
    renderContainer();
    const dialog = await openFormWithSub();
    await userEvent.click(within(dialog).getByRole("button", { name: /Tạo mã đơn tự động/ }));
    const code = within(dialog).getByRole("textbox", { name: /Mã đơn hàng/ });
    expect((code as HTMLInputElement).value).toMatch(/^DH\d{6}-\d{4}$/);
  });

  it("warns when the code already belongs to an unpaid order", async () => {
    mswServer.use(http.get(base, () => HttpResponse.json({ rows: [activeOrder], total: 1 })));
    renderContainer();
    const dialog = await openFormWithSub();
    const code = within(dialog).getByRole("textbox", { name: /Mã đơn hàng/ });
    await userEvent.type(code, "INV-1");
    await userEvent.tab();
    expect(await within(dialog).findByText(/Mã này đã có/)).toBeInTheDocument();
  });

  it("shows the result in the same dialog and returns to a fresh form for another order", async () => {
    mswServer.use(http.post(base, () =>
      HttpResponse.json(makeOrder({ orderCode: "INV-9", qrCode: "new-qr", feeAmount: 8250, netAmount: 241750 }), { status: 201 }),
    ));
    renderContainer();
    const dialog = await fillValidForm();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    expect(await screen.findByRole("heading", { name: /Đã tạo đơn INV-9/ })).toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: /Tạo đơn khác/ }));
    expect(await screen.findByRole("textbox", { name: /Mã đơn hàng/ })).toHaveValue("");
  });

  it("shows customer payable total and +fee on QR popup when customer bears the fee", async () => {
    mswServer.use(http.post(base, () =>
      HttpResponse.json(
        makeOrder({
          orderCode: "DH261221-9789",
          amount: 100_000,
          feeAmount: 660,
          netAmount: 100_000,
          feeBearer: "SENDER",
          payableAmount: 100_660,
          qrCode: "sender-qr",
        }),
        { status: 201 },
      ),
    ));
    renderContainer();
    const dialog = await fillValidForm();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    const created = await screen.findByRole("dialog");
    expect(within(created).getByText("+660 vnđ")).toBeInTheDocument();
    expect(within(created).getAllByText("100.660 vnđ")).toHaveLength(2);
    expect(within(created).getByText("100.000 vnđ")).toBeInTheDocument();
  });

  it("shows zero customer fee (Miễn phí) and exact order amount when merchant bears the fee", async () => {
    mswServer.use(http.post(base, () =>
      HttpResponse.json(
        makeOrder({
          orderCode: "DH261221-4835",
          amount: 100_000,
          feeAmount: 660,
          netAmount: 99_340,
          feeBearer: "MERCHANT",
          payableAmount: 100_000,
          qrCode: "merchant-qr",
        }),
        { status: 201 },
      ),
    ));
    renderContainer();
    const dialog = await fillValidForm();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tạo đơn hàng" }));
    const created = await screen.findByRole("dialog");
    expect(within(created).getByText("Miễn phí")).toBeInTheDocument();
    expect(within(created).queryByText(/660/)).not.toBeInTheDocument();
    expect(within(created).queryByText(/99\.340/)).not.toBeInTheDocument();
    expect(within(created).getAllByText("100.000 vnđ")).toHaveLength(3);
  });

});

describe("order list filters", () => {
  it("searches by status, Sub-merchant and created date", async () => {
    mswServer.use(http.get("/api/v1/admin/sub-merchants/choices", () => HttpResponse.json([
      { id: "11111111-1111-4111-8111-111111111111", code: "MC1-S001", name: "Halo tech", status: "ACTIVE" },
      { id: "44444444-4444-4444-8444-444444444444", code: "MC1-S002", name: "Kho Bắc", status: "ACTIVE" },
    ])));
    renderContainer();
    await screen.findByText("INV-1");
    const filter = screen.getByRole("form", { name: "Bộ lọc tìm kiếm" });
    await chooseOption(filter, /Trạng thái/, /Thành công/);
    await userEvent.click(within(filter).getByRole("button", { name: /Sub-merchant/ }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /Halo tech/ }));
    await userEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await userEvent.click(within(filter).getByRole("button", { name: "Tìm kiếm" }));
    const url = new URL(String(push.mock.calls.at(-1)?.[0]), "http://localhost");
    expect(url.searchParams.get("status")).toBe("SUCCESS");
    expect(url.searchParams.get("subMerchantIds")).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("labels the order-code box as order code or transaction code", async () => {
    renderContainer();
    await screen.findByText("INV-1");
    expect(screen.getByRole("textbox", { name: "Mã đơn / Mã GD" })).toBeInTheDocument();
  });

  it("shows where the order is going: the Sub-merchant and payment method columns", async () => {
    listReturns([makeOrder({ subMerchantCode: "MC1-S001", subMerchantName: "Halo tech", acceptedPaymentMethod: "DOMESTIC_CARD" })]);
    renderContainer();
    expect(await screen.findByText("Halo tech")).toBeInTheDocument();
    expect(screen.getByText("Thẻ nội địa")).toBeInTheDocument();
  });
});

describe("order detail", () => {
  it("shows a posting order as 'Đang xử lý' without offering a QR", async () => {
    const order = makeOrder({ status: "CREDIT_POSTING", qrCode: "qr" });
    listReturns([order]);
    mswServer.use(http.get(`${base}/${order.id}`, () => HttpResponse.json(order)));
    renderContainer();
    expect(await screen.findByText("Đang xử lý")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
    expect(await screen.findByText(/Hệ thống đang ghi có/)).toBeInTheDocument();
    expect(screen.queryByTitle(/Mã QR đơn INV-1/)).not.toBeInTheDocument();
  });

  it("still shows the retired CREDIT_RECONCILIATION_REQUIRED as 'Đang xử lý' (alias chuyển tiếp)", async () => {
    const order = makeOrder({ status: "CREDIT_RECONCILIATION_REQUIRED" as never, qrCode: "qr" });
    listReturns([order]);
    mswServer.use(http.get(`${base}/${order.id}`, () => HttpResponse.json(order)));
    renderContainer();
    expect(await screen.findByText("Đang xử lý")).toBeInTheDocument();
    expect(screen.queryByText("Cần đối soát")).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
    expect(await screen.findByText(/Hệ thống đang ghi có/)).toBeInTheDocument();
    expect(screen.queryByTitle(/Mã QR đơn INV-1/)).not.toBeInTheDocument();
  });

  it("starts a revenue refund from a paid order, closing the detail first", async () => {
    const order = makeOrder({ status: "SUCCESS" });
    listReturns([order]);
    mswServer.use(http.get(`${base}/${order.id}`, () => HttpResponse.json(order)));
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Hoàn tiền" }));
    const dialog = await screen.findByRole("dialog", { name: "Tạo yêu cầu hoàn tiền" });
    expect(dialog).toHaveTextContent("Đơn hàng INV-1");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("shows the QR with its countdown for an unpaid order", async () => {
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
    expect(await screen.findByTitle(/Mã QR đơn INV-1/)).toBeInTheDocument();
    expect(screen.getByText(/Mã QR còn hiệu lực/)).toBeInTheDocument();
  });
});

describe("refund and dispute entries", () => {
  const paid = makeOrder({ status: "SUCCESS", transactionCode: "FM26NEFQ9", paidAt: "2026-11-02T14:17:54", feeAmount: 30000, netAmount: 120000 });
  const openDetail = async () => {
    mswServer.use(http.get(`${base}/${paid.id}`, () => HttpResponse.json(paid)));
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
  };

  it("offers Hoàn tiền on the row of a paid order and opens the refund form", async () => {
    listReturns([paid]);
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Hoàn tiền đơn INV-1/ }));
    const dialog = await screen.findByRole("dialog", { name: "Tạo yêu cầu hoàn tiền" });
    expect(dialog).toHaveTextContent("Đơn hàng INV-1");
  });

  it("hides the row refund for an unpaid order or without CREATE_REFUND", async () => {
    renderContainer();
    await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ });
    expect(screen.queryByRole("button", { name: /Hoàn tiền đơn INV-1/ })).not.toBeInTheDocument();
    cleanup();
    listReturns([paid]);
    renderContainer({ abilities: { ...abilities, canRefund: false } });
    await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ });
    expect(screen.queryByRole("button", { name: /Hoàn tiền đơn INV-1/ })).not.toBeInTheDocument();
  });

  it("shows the payment time, fee and net amount, with a dash when not paid", async () => {
    listReturns([paid, makeOrder({ id: "44444444-4444-4444-8444-444444444444", orderCode: "INV-2" })]);
    renderContainer();
    expect(await screen.findByText("Thời gian thanh toán")).toBeInTheDocument();
    await openDetail();
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Thời gian thanh toán")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("30.000");
    expect(dialog).toHaveTextContent("120.000");
    // Chốt 21/12/2026: Portal không hiện ngân hàng nhận tiền (Admin CMS vẫn hiện).
    expect(within(dialog).queryByText("Ngân hàng")).not.toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("Vietcombank");
  });

  it("shows Tra soát in the detail only with CREATE_DISPUTE and a transaction code", async () => {
    listReturns([paid]);
    renderContainer();
    await openDetail();
    await userEvent.click(await screen.findByRole("button", { name: "Tra soát" }));
    expect(await screen.findByRole("dialog", { name: "Khởi tạo yêu cầu Tra soát" })).toBeInTheDocument();
  });

  it("hides Tra soát without CREATE_DISPUTE or when the order has no transaction code", async () => {
    listReturns([paid]);
    renderContainer({ abilities: { ...abilities, canDispute: false } });
    await openDetail();
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Tra soát" })).not.toBeInTheDocument();
    cleanup();
    const noCode = { ...paid, transactionCode: null };
    listReturns([noCode]);
    mswServer.use(http.get(`${base}/${noCode.id}`, () => HttpResponse.json(noCode)));
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ }));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Tra soát" })).not.toBeInTheDocument();
  });
});

describe("complaint entry on the row", () => {
  const paid = makeOrder({ status: "SUCCESS", transactionCode: "FM26NEFQ9", paidAt: "2026-11-02T14:17:54" });
  it("shows the transaction code under the order code and a Khiếu nại button on a paid order", async () => {
    listReturns([paid]);
    renderContainer();
    const row = await screen.findByRole("button", { name: /Khiếu nại đơn INV-1/ });
    expect(row).toBeEnabled();
    expect(screen.getByText(paid.transactionCode!)).toBeInTheDocument();
    await userEvent.click(row);
    const dialog = await screen.findByRole("dialog", { name: "Khởi tạo yêu cầu Tra soát" });
    // Mã cố định lấy từ đơn: đúng nhãn "Mã giao dịch", kèm mã đơn hàng để đối chiếu.
    expect(dialog).toHaveTextContent(`Mã giao dịch: ${paid.transactionCode}`);
    expect(dialog).toHaveTextContent("Mã đơn hàng: INV-1");
  });

  it("hides it for an unpaid order, an order without a transaction code, and without CREATE_DISPUTE", async () => {
    listReturns([makeOrder({ status: "ACTIVE", transactionCode: null })]);
    renderContainer();
    await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ });
    expect(screen.queryByRole("button", { name: /Khiếu nại đơn/ })).not.toBeInTheDocument();
    cleanup();
    listReturns([{ ...paid, transactionCode: null }]);
    renderContainer();
    await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ });
    expect(screen.queryByRole("button", { name: /Khiếu nại đơn/ })).not.toBeInTheDocument();
    cleanup();
    listReturns([paid]);
    renderContainer({ abilities: { ...abilities, canDispute: false } });
    await screen.findByRole("button", { name: /Xem chi tiết đơn INV-1/ });
    expect(screen.queryByRole("button", { name: /Khiếu nại đơn/ })).not.toBeInTheDocument();
  });
});

describe("cancel order", () => {
  const openCancel = async () => {
    await userEvent.click(await screen.findByRole("button", { name: /Hủy đơn INV-1/ }));
    return screen.findByRole("dialog");
  };

  it("offers the action only for an ACTIVE order and a session with CANCEL_ORDER", async () => {
    listReturns([makeOrder({ status: "SUCCESS" })]);
    const paid = renderContainer();
    await screen.findByText("INV-1");
    expect(screen.queryByRole("button", { name: /Hủy đơn INV-1/ })).not.toBeInTheDocument();
    paid.unmount();
    listReturns([activeOrder]);
    renderContainer({ abilities: { ...abilities, canCancel: false } });
    await screen.findByText("INV-1");
    expect(screen.queryByRole("button", { name: /Hủy đơn INV-1/ })).not.toBeInTheDocument();
  });

  it("confirms, posts the cancel and closes the dialog", async () => {
    const cancelled = vi.fn();
    mswServer.use(http.post(`${base}/${activeOrder.id}/cancel`, () => {
      cancelled();
      return HttpResponse.json({ ...activeOrder, status: "CANCELLED", qrCode: null });
    }));
    renderContainer();
    const dialog = await openCancel();
    await userEvent.click(within(dialog).getByRole("button", { name: "Hủy đơn" }));
    await waitFor(() => expect(cancelled).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog open with the possibly-paid warning when the bank refuses", async () => {
    mswServer.use(http.post(`${base}/${activeOrder.id}/cancel`, () =>
      HttpResponse.json({ message: "Đơn hàng có thể đã được thanh toán", code: "BANK_CANCEL_REJECTED" }, { status: 409 }),
    ));
    renderContainer();
    const dialog = await openCancel();
    await userEvent.click(within(dialog).getByRole("button", { name: "Hủy đơn" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("đã được thanh toán");
    expect(await within(dialog).findByRole("button", { name: "Thử hủy lại" })).toBeInTheDocument();
  });
});
