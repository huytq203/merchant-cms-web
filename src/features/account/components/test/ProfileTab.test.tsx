// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ProfileTab } from "../ProfileTab";

afterEach(cleanup);

const user = { userId: "user-1", username: "Test User", email: "user@example.com", phone: "0912345678", status: "ACTIVE" as const, merchantIds: [], merchants: [], subMerchantIds: [], permissions: [], authorizationVersion: 1 };

it("shows the account details read-only, with nothing to edit or save (no BE update API)", () => {
  render(<ProfileTab user={user} />);
  expect(screen.getByText("Test User")).toBeInTheDocument();
  expect(screen.getByText("0912345678")).toBeInTheDocument();
  expect(screen.getByText("user@example.com")).toBeInTheDocument();
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});
