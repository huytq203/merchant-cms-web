// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { mswServer } from "@/test/msw";
import { TerminalsContainer } from "../TerminalsContainer";
import type { TerminalRow } from "../../types";

// Cờ QR tĩnh đổi được theo từng test: mặc định tắt (chốt 10/12/2026), test "bật" mô phỏng lúc BE bật lại.
const flag = vi.hoisted(() => ({ enabled: false }));
vi.mock("@/features/static-qrs/constants/static-qr.constants", () => ({
  get STATIC_QR_ENABLED() {
    return flag.enabled;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/terminals" }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const subMerchantId = "11111111-1111-4111-8111-111111111111";
const row: TerminalRow = {
  id: "33333333-3333-4333-8333-333333333333",
  tid: "TML000001",
  name: "Quầy 1",
  terminalType: "POS",
  address: "Hà Nội",
  status: "ACTIVE",
  lockSource: null,
  subMerchantId,
  subMerchantCode: "SM001",
  subMerchantName: "Điểm bán",
  merchantId: "22222222-2222-4222-8222-222222222222",
  contactPhone: null,
  createdAt: null,
};

function renderContainer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TerminalsContainer filter={{ page: 1, pageSize: 10, subMerchantIds: [subMerchantId] }} canManage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  flag.enabled = false;
  mswServer.use(
    http.get("/api/v1/admin/terminals", () => HttpResponse.json({ rows: [row], total: 1 })),
    http.get("/api/v1/admin/sub-merchants/choices", () => HttpResponse.json([{ id: subMerchantId, code: "SM001", name: "Điểm bán", status: "ACTIVE" }])),
  );
});
afterEach(cleanup);

describe("terminals container: QR tĩnh theo cờ", () => {
  it("ẩn nút QR tĩnh khi cờ tắt nhưng giữ các thao tác khác", async () => {
    renderContainer();
    expect(await screen.findByRole("button", { name: "Xem chi tiết Quầy 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /QR tĩnh/ })).not.toBeInTheDocument();
  });

  it("hiện nút QR tĩnh khi cờ bật", async () => {
    flag.enabled = true;
    renderContainer();
    expect(await screen.findByRole("button", { name: "QR tĩnh Quầy 1" })).toBeInTheDocument();
  });
});
