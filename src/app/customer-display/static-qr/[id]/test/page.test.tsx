// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

// Cờ QR tĩnh đổi được theo từng test: mặc định tắt (chốt 10/12/2026); "bật" mô phỏng lúc BE bật lại để giữ nhánh cũ.
const flag = vi.hoisted(() => ({ enabled: false }));
const session = vi.hoisted(() => ({ permissions: ["CREATE_ORDER"] as string[] }));
const screenSpy = vi.hoisted(() => vi.fn());
vi.mock("@/features/static-qrs/constants/static-qr.constants", () => ({
  get STATIC_QR_ENABLED() {
    return flag.enabled;
  },
}));
vi.mock("@/features/customer-display/components/CustomerDisplayScreen", () => ({
  CustomerDisplayScreen: (props: unknown) => {
    screenSpy(props);
    return null;
  },
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession: async () => ({ permissions: session.permissions }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));

import StaticQrCustomerDisplayPage from "../page";

const ID = "88888888-8888-4888-8888-888888888888";
const renderPage = async (id = ID) => render(await StaticQrCustomerDisplayPage({ params: Promise.resolve({ id }) }));

beforeEach(() => {
  flag.enabled = false;
  session.permissions = ["CREATE_ORDER"];
  screenSpy.mockClear();
});
afterEach(cleanup);

describe("trang hiển thị QR tĩnh", () => {
  it("báo tạm dừng và không dựng màn hiển thị khi cờ tắt", async () => {
    await renderPage();
    expect(screen.getByText("Tính năng mã QR tĩnh đang tạm dừng")).toBeInTheDocument();
    expect(screenSpy).not.toHaveBeenCalled();
  });

  it("cờ tắt vẫn kiểm quyền trước: không có quyền thì không thấy thông báo tạm dừng", async () => {
    session.permissions = [];
    await renderPage();
    expect(screen.queryByText("Tính năng mã QR tĩnh đang tạm dừng")).not.toBeInTheDocument();
    expect(screenSpy).not.toHaveBeenCalled();
  });

  it("cờ bật: dựng màn hiển thị của mã tĩnh như trước", async () => {
    flag.enabled = true;
    await renderPage();
    expect(screen.queryByText("Tính năng mã QR tĩnh đang tạm dừng")).not.toBeInTheDocument();
    expect(screenSpy).toHaveBeenCalledWith({ source: { kind: "static-qr", id: ID } });
  });
});
