// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { mswServer } from "@/test/msw";
import { WithdrawalsContainer } from "../WithdrawalsContainer";
import type { Withdrawal, WithdrawalListFilter, WithdrawalReceivingAccount } from "../../types/types";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/withdrawal", useSearchParams: () => new URLSearchParams() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const base = "/api/v1/admin/withdrawals";
const merchantId = "22222222-2222-4222-8222-222222222222";
const subMerchantId = "11111111-1111-4111-8111-111111111111";
const otherSubId = "55555555-5555-4555-8555-555555555555";
const twoSubs = [
  { id: subMerchantId, label: "SUB1 · Cửa hàng A" },
  { id: otherSubId, label: "SUB2 · Cửa hàng B" },
];
const filter: WithdrawalListFilter = { page: 1, pageSize: 10 };
const abilities = { canCreate: true };
const bankOption: WithdrawalReceivingAccount = {
  id: "44444444-4444-4444-8444-444444444444",
  bankCode: "VCB",
  accountNumberMasked: "xxxx1789",
  accountName: "CONG TY A",
  accountStatus: "PENDING_VERIFICATION",
};
const makeWithdrawal = (overrides: Partial<Withdrawal> = {}): Withdrawal => ({
  id: "33333333-3333-4333-8333-333333333333",
  merchantId,
  transactionCode: "WD2601",
  requestType: "MANUAL",
  amount: 5_000_000,
  fee: 5_500,
  feeBaseAmount: 5_000_000,
  grossAmount: 5_000_000,
  feeAmount: 5_500,
  escrowSetoffAmount: 0,
  netPayoutAmount: 4_994_500,
  zeroNetConfirmed: false,
  withdrawalMode: null,
  currency: "VND",
  bankCode: "VCB",
  bankAccountMasked: "xxxx1789",
  bankAccountName: "CONG TY A",
  status: "PENDING",
  bankRefId: null,
  reason: "Rút doanh thu",
  createdAt: "2026-01-13T09:30:00",
  updatedAt: null,
  setoffAmount: 0,
  netReceived: 4_994_500,
  payoutFeeMode: "DEDUCT",
  pocket: null,
  pocketLabel: null,
  awaitingManualPayout: false,
  fundsTotal: null,
  funds: null,
  ...overrides,
});
const pending = makeWithdrawal();
const makeBalance = (overrides: Record<string, unknown> = {}) => ({
  subMerchantId, availableBalance: 128_450_000, heldBalance: 200_000, pendingSettlement: 300_000, readyAmount: 6_000_000,
  setoff: 1_000, fee: 5_500, netReceived: 5_993_500, zeroNet: false, dailyLimitRemaining: 500_000_000,
  dailyCountRemaining: null, minimumAmount: 10_000, maximumAmount: null, asOf: "2026-10-26T03:00:00Z", ...overrides,
});
const challenge = { otpSessionId: "session-1", maskedRecipient: "ow***@example.com", expiresInSeconds: 300, canResendAfterSeconds: 60 };
const codeError = (code: string, message: string, status = 409) => HttpResponse.json({ message, code }, { status });

function renderContainer(props: Partial<{ abilities: typeof abilities; subChoices: typeof twoSubs }> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WithdrawalsContainer filter={filter} abilities={props.abilities ?? abilities} subChoices={props.subChoices ?? twoSubs} />
    </QueryClientProvider>,
  );
}

function listReturns(rows: Withdrawal[]) {
  mswServer.use(http.get(base, () => HttpResponse.json({ rows, total: rows.length })));
}

/** Records the Sub of every balance request and answers with the given figures. */
function balanceReturns(balance = makeBalance()) {
  const requests: (string | null)[] = [];
  mswServer.use(http.get(`${base}/balance`, ({ request }) => {
    requests.push(new URL(request.url).searchParams.get("subMerchantId"));
    return HttpResponse.json(balance);
  }));
  return requests;
}

/** Ghi lại subMerchantId của mỗi lần hỏi TK đang gán và trả TK đã cho (null = Sub chưa gán TK). */
function receivingAccountReturns(account: WithdrawalReceivingAccount | null = bankOption) {
  const requests: (string | null)[] = [];
  mswServer.use(http.get(`${base}/receiving-account`, ({ request }) => {
    requests.push(new URL(request.url).searchParams.get("subMerchantId"));
    return HttpResponse.json({ account });
  }));
  return requests;
}

beforeEach(() => {
  listReturns([pending]);
  receivingAccountReturns();
  mswServer.use(
    http.post(`${base}/otp-challenge`, () => HttpResponse.json(challenge)),
    http.get("/api/v1/admin/sub-merchants/choices", () => HttpResponse.json([])),
  );
  balanceReturns();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function openCreateModal() {
  await userEvent.click(screen.getByRole("button", { name: /Tạo yêu cầu rút tiền/ }));
  return screen.findByRole("dialog");
}

async function pickSub(dialog: HTMLElement, name: RegExp = /SUB1/) {
  await userEvent.click(within(dialog).getByRole("combobox", { name: /Sub-merchant/ }));
  await userEvent.click(await screen.findByRole("option", { name }));
}

/** Chỉ cần chọn Sub: TK nhận là TK đang gán cho Sub (SRS v2). */
async function pickAccount(dialog: HTMLElement) {
  await pickSub(dialog);
}

async function selectAccount(dialog: HTMLElement) {
  await pickAccount(dialog);
  await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
}

async function goToReview(dialog: HTMLElement) {
  await selectAccount(dialog);
  await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
  await within(dialog).findByText(/xxxx1789/);
}

async function goToCode(dialog: HTMLElement) {
  await goToReview(dialog);
  await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
  await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
}

async function typeCode(code = "123456") {
  await userEvent.click(screen.getByRole("textbox", { name: "Digit 1 of 6" }));
  await userEvent.keyboard(code);
}

async function sendWithCode(dialog: HTMLElement) {
  await typeCode();
  await userEvent.click(within(dialog).getByRole("button", { name: "Gửi yêu cầu" }));
}

describe("withdrawals container states", () => {
  it("shows loading, error, empty and data states", async () => {
    mswServer.use(http.get(base, () => new Promise(() => {})));
    const loading = renderContainer();
    expect(screen.getByRole("status")).toBeInTheDocument();
    loading.unmount();
    mswServer.use(http.get(base, () => HttpResponse.json({ message: "Không tải được" }, { status: 500 })));
    const error = renderContainer();
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tải được");
    error.unmount();
    listReturns([]);
    const empty = renderContainer();
    expect(await screen.findByText("Chưa có yêu cầu rút tiền")).toBeInTheDocument();
    empty.unmount();
    listReturns([pending]);
    renderContainer();
    expect(await screen.findByText("WD2601")).toBeInTheDocument();
    expect(screen.getByText("xxxx1789", { exact: false })).toBeInTheDocument();
  });

  it("lists amount, escrow setoff, fee and net received; the fee is not added on top for a Sub request", async () => {
    listReturns([makeWithdrawal({ amount: 1_568_000, setoffAmount: 1_000_000, fee: 5_680, netReceived: 562_320 })]);
    renderContainer();
    const row = (await screen.findByText("WD2601")).closest("tr") as HTMLElement;
    const headers = screen.getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(headers).toEqual(expect.arrayContaining(["Số tiền rút", "Cấn trừ ký quỹ", "Phí rút", "Thực nhận"]));
    expect(headers).not.toContain("Tổng trừ ví");
    expect(within(row).getByText("1.568.000 vnđ")).toBeInTheDocument();
    expect(within(row).getByText("1.000.000 vnđ")).toBeInTheDocument();
    expect(within(row).getByText("5.680 vnđ")).toBeInTheDocument();
    expect(within(row).getByText("562.320 vnđ")).toBeInTheDocument();
    expect(within(row).queryByText("1.573.680 vnđ")).not.toBeInTheDocument();
  });

  it("says the fee was charged on top for an old ADD_ON request", async () => {
    listReturns([makeWithdrawal({ payoutFeeMode: "ADD_ON", netReceived: 5_000_000 })]);
    renderContainer();
    const row = (await screen.findByText("WD2601")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Tổng trừ ví 5.005.500 vnđ")).toBeInTheDocument();
  });

  it("labels the requests the system made as automatic withdrawals", async () => {
    listReturns([makeWithdrawal({ id: "55555555-5555-4555-8555-555555555555", transactionCode: "WD2602", requestType: "AUTO_SWEEP" }), pending]);
    renderContainer();
    const automatic = (await screen.findByText("WD2602")).closest("tr") as HTMLElement;
    expect(within(automatic).getByText("Rút tự động")).toBeInTheDocument();
    const manual = screen.getByText("WD2601").closest("tr") as HTMLElement;
    expect(within(manual).queryByText("Rút tự động")).not.toBeInTheDocument();
  });

  it("hides the create button without CREATE_WITHDRAWAL", async () => {
    renderContainer({ abilities: { canCreate: false } });
    await screen.findByText("WD2601");
    expect(screen.queryByRole("button", { name: /Tạo yêu cầu rút tiền/ })).not.toBeInTheDocument();
  });
});

describe("filters", () => {
  it("does not ask for a balance on the list: it belongs to one Sub", async () => {
    const requests = balanceReturns();
    renderContainer();
    await screen.findByText("WD2601");
    expect(requests).toEqual([]);
  });

  it("searches by code, stage and day and puts them in the URL", async () => {
    renderContainer();
    await screen.findByText("WD2601");
    const filter = screen.getByRole("form", { name: "Bộ lọc tìm kiếm" });
    await userEvent.type(within(filter).getByRole("textbox", { name: "Mã giao dịch" }), "WD26");
    await userEvent.click(within(filter).getByRole("combobox", { name: /Trạng thái/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Đang xử lý" }));
    await userEvent.click(within(filter).getByRole("button", { name: "Tìm kiếm" }));
    const url = new URL(String(push.mock.calls.at(-1)?.[0]), "http://localhost");
    expect(url.searchParams.get("transactionCode")).toBe("WD26");
    expect(url.searchParams.get("status")).toBe("PROCESSING");
    expect(url.searchParams.get("page")).toBe("1");
  });

  it("offers four stages (no reconciliation) instead of the BE statuses", async () => {
    renderContainer();
    await screen.findByText("WD2601");
    await userEvent.click(within(screen.getByRole("form", { name: "Bộ lọc tìm kiếm" })).getByRole("combobox", { name: /Trạng thái/ }));
    expect(within(await screen.findByRole("listbox")).getAllByRole("option")).toHaveLength(4);
  });
});

describe("create withdrawal modal: account and balance", () => {
  it("asks for no balance until a Sub is chosen, then asks for the balance of that Sub", async () => {
    const requests = balanceReturns();
    renderContainer();
    const dialog = await openCreateModal();
    expect(await within(dialog).findByText("Chọn Sub-merchant để xem số tiền sẵn sàng rút.")).toBeInTheDocument();
    expect(requests).toEqual([]);
    await selectAccount(dialog);
    expect(requests).toEqual([subMerchantId]);
  });

  it("shows the ready amount, setoff, fee and net received, and has no amount to type", async () => {
    renderContainer();
    const dialog = await openCreateModal();
    await selectAccount(dialog);
    const panel = within(dialog).getByRole("region", { name: "Số tiền sẵn sàng rút" });
    expect(within(panel).getByText(/6\.000\.000/)).toBeInTheDocument();
    expect(within(panel).getByText(/5\.993\.500/)).toBeInTheDocument();
    expect(within(panel).getByText(/5\.500/)).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox", { name: /Số tiền/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Rút tối đa" })).not.toBeInTheDocument();
  });

  it("shows the escrow shortfall before and after this request when the escrow is short", async () => {
    balanceReturns(makeBalance({ readyAmount: 1_568, setoff: 1_568, fee: 0, netReceived: 0, zeroNet: true,
      escrowShortfallBefore: 5_680, escrowShortfallAfter: 4_112 }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickAccount(dialog);
    const panel = await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    expect(await within(panel).findByText("Ký quỹ còn thiếu trước khi rút")).toBeInTheDocument();
    expect(within(panel).getByText("Ký quỹ còn thiếu sau lệnh này")).toBeInTheDocument();
    expect(within(panel).getByText(/5\.680/)).toBeInTheDocument();
    expect(within(panel).getByText(/4\.112/)).toBeInTheDocument();
  });

  it("hides the escrow shortfall rows when nothing is missing", async () => {
    balanceReturns(makeBalance({ escrowShortfallBefore: 0, escrowShortfallAfter: 0 }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickAccount(dialog);
    await within(dialog).findByText(/5\.993\.500/);
    expect(within(dialog).queryByText("Ký quỹ còn thiếu trước khi rút")).not.toBeInTheDocument();
  });

  it("blocks the request when the remainder after the setoff cannot pay the fee", async () => {
    balanceReturns(makeBalance({ readyAmount: 10_000, setoff: 7_000, fee: 5_500, netReceived: 0, zeroNet: false,
      blocker: "FEE_EXCEEDS_REMAINDER", blockerMessage: "Số tiền còn lại sau cấn trừ ký quỹ không đủ trả phí rút" }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickAccount(dialog);
    expect(await within(dialog).findByText("Số tiền còn lại sau cấn trừ ký quỹ không đủ trả phí rút")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("blocks the request and says why when nothing is ready to withdraw", async () => {
    balanceReturns(makeBalance({ readyAmount: 0, netReceived: 0, fee: 0, setoff: 0 }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickAccount(dialog);
    expect(await within(dialog).findByText(/Chưa có khoản nào sẵn sàng/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("blocks a manual request for a Sub that withdraws automatically, and says why", async () => {
    balanceReturns(makeBalance({ automaticSettlement: true }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickAccount(dialog);
    expect(await within(dialog).findByText(/Điểm bán đang rút tự động theo chu kỳ/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("cannot go to the review step before a Sub is chosen", async () => {
    renderContainer();
    const dialog = await openCreateModal();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("says the ledger could not be read, with a retry that asks again, instead of showing zero", async () => {
    let calls = 0;
    mswServer.use(http.get(`${base}/balance`, () => {
      calls += 1;
      return calls === 1
        ? HttpResponse.json({ message: "Hệ thống đang gặp sự cố", code: "HTTP_503" }, { status: 502 })
        : HttpResponse.json(makeBalance());
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickAccount(dialog);
    expect(await within(dialog).findByText(/Chưa đọc được số dư từ sổ cái/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Thử lại" }));
    expect(await within(dialog).findByText(/6\.000\.000/)).toBeInTheDocument();
  });
});

describe("create withdrawal modal: Sub first, its one account shown (SRS v2)", () => {
  const unassigned = "Sub-merchant chưa được gán tài khoản ngân hàng nhận doanh thu nên chưa tạo được lệnh rút; hãy gán tài khoản tại Danh sách tài khoản ngân hàng";
  const locked = "Tài khoản ngân hàng của Sub-merchant đang bị khóa nên chưa rút được; vui lòng liên hệ Flexpay hoặc gán tài khoản khác";

  it("lists the Subs the user may see and asks for the account and balance of the chosen Sub only", async () => {
    const accountRequests = receivingAccountReturns();
    const balanceRequests = balanceReturns();
    renderContainer();
    const dialog = await openCreateModal();
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toBeInTheDocument();
    expect(accountRequests).toEqual([]);
    await pickSub(dialog, /SUB2/);
    await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    expect(accountRequests).toEqual([otherSubId]);
    expect(balanceRequests).toEqual([otherSubId]);
  });

  it("preselects the Sub when the user is assigned only one", async () => {
    const balanceRequests = balanceReturns();
    renderContainer({ subChoices: twoSubs.slice(0, 1) });
    const dialog = await openCreateModal();
    await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toHaveTextContent(/SUB1/);
    expect(balanceRequests).toEqual([subMerchantId]);
  });

  it("shows the account assigned to the Sub read-only, with its status, and offers no account picker", async () => {
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    const box = await within(dialog).findByLabelText("Tài khoản nhận");
    expect(within(box).getByText(/xxxx1789/)).toBeInTheDocument();
    expect(within(box).getByText("CONG TY A")).toBeInTheDocument();
    // Chờ xác minh vẫn rút được: chỉ hiển thị trạng thái, không chặn.
    expect(within(box).getByText("Chờ xác minh")).toBeInTheDocument();
    expect(within(dialog).queryByRole("combobox", { name: /Tài khoản nhận/ })).not.toBeInTheDocument();
    await within(dialog).findByText(/5\.993\.500/);
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeEnabled();
  });

  it("asks the balance with the id of the assigned account, once it is known", async () => {
    const accounts: (string | null)[] = [];
    mswServer.use(http.get(`${base}/balance`, ({ request }) => {
      accounts.push(new URL(request.url).searchParams.get("bankAccountId"));
      return HttpResponse.json(makeBalance());
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await within(dialog).findByText(/5\.993\.500/);
    expect(accounts).toEqual([bankOption.id]);
  });

  it("blocks a Sub with no account and shows the BE message (409 5736) word for word", async () => {
    receivingAccountReturns(null);
    mswServer.use(http.get(`${base}/balance`, () => codeError("5736", unassigned)));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    expect(await within(dialog).findByText(unassigned)).toBeInTheDocument();
    expect(within(dialog).getByText("Sub-merchant chưa được gán tài khoản ngân hàng")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Thử lại" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("blocks a Sub with no account even when the balance itself is readable", async () => {
    receivingAccountReturns(null);
    balanceReturns(makeBalance({ fee: null, netReceived: null, blocker: "BANK_ACCOUNT_REQUIRED", blockerMessage: unassigned }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    expect(await within(dialog).findByText(unassigned)).toBeInTheDocument();
    expect(within(dialog).getAllByText("Chưa có tài khoản nhận")).toHaveLength(2);
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("shows a locked account and the BE message (409 5738) word for word", async () => {
    receivingAccountReturns({ ...bankOption, accountStatus: "LOCKED" });
    mswServer.use(http.get(`${base}/balance`, () => codeError("5738", locked)));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    expect(await within(dialog).findByText(locked)).toBeInTheDocument();
    expect(within(await within(dialog).findByLabelText("Tài khoản nhận")).getByText("Khóa")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("shows the account and balance of the new Sub when another Sub is chosen", async () => {
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await within(dialog).findByText(/xxxx1789/);
    receivingAccountReturns(null);
    await pickSub(dialog, /SUB2/);
    expect(await within(dialog).findByText("Sub-merchant chưa được gán tài khoản ngân hàng")).toBeInTheDocument();
    expect(within(dialog).queryByText(/xxxx1789/)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("goes back to step 1 and shows the BE message when the account is locked meanwhile (5738 on send)", async () => {
    mswServer.use(http.post(base, () => codeError("5738", locked)));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    receivingAccountReturns({ ...bankOption, accountStatus: "LOCKED" });
    await sendWithCode(dialog);
    expect(await within(dialog).findByText(locked)).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toBeInTheDocument();
  });
});

describe("create withdrawal modal: code and send", () => {
  it("asks for the code for the account and the ready amount, and asks again with the same pair on resend", async () => {
    const bodies: unknown[] = [];
    mswServer.use(http.post(`${base}/otp-challenge`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ ...challenge, canResendAfterSeconds: 0 });
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await userEvent.click(await within(dialog).findByRole("button", { name: "Gửi lại mã" }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies).toEqual([
      { subMerchantId, bankAccountId: bankOption.id, amount: 6_000_000 },
      { subMerchantId, bankAccountId: bankOption.id, amount: 6_000_000 },
    ]);
  });

  it("goes review, email code, then posts the ready amount and the code once and shows the result", async () => {
    const bodies: unknown[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      await new Promise((resolve) => setTimeout(resolve, 50));
      return HttpResponse.json(makeWithdrawal({ amount: 6_000_000, fee: 5_500 }), { status: 201 });
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToReview(dialog);
    expect(within(dialog).queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    expect(await within(dialog).findByText(/ow\*\*\*@example\.com/)).toBeInTheDocument();
    await typeCode();
    await userEvent.dblClick(within(dialog).getByRole("button", { name: "Gửi yêu cầu" }));
    expect(await screen.findByRole("heading", { name: "Đã gửi yêu cầu rút tiền" })).toBeInTheDocument();
    expect(bodies).toHaveLength(1);
    expect(Object.keys(bodies[0] as object).sort()).toEqual(["amount", "bankAccountId", "idempotencyKey", "otp", "subMerchantId"]);
    expect(bodies[0]).toMatchObject({
      subMerchantId, bankAccountId: bankOption.id, amount: 6_000_000, otp: { otpSessionId: "session-1", otp: "123456" },
    });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("shows a wrong code (5732) on the code step and keeps the account", async () => {
    mswServer.use(http.post(base, () => codeError("MERCHANT_SENSITIVE_OTP_INVALID", "Mã OTP không đúng hoặc đã hết hạn", 400)));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await sendWithCode(dialog);
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Mã OTP không đúng hoặc đã hết hạn");
    expect(within(dialog).getByRole("textbox", { name: "Digit 1 of 6" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Quay lại" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Quay lại" }));
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toHaveTextContent(/SUB1/);
  });

  it("keeps the code step when BE says the code is missing (5731)", async () => {
    mswServer.use(http.post(base, () => codeError("5731", "Cần nhập mã OTP để rút tiền", 400)));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await sendWithCode(dialog);
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Cần nhập mã OTP để rút tiền");
    expect(within(dialog).getByRole("textbox", { name: "Digit 1 of 6" })).toBeInTheDocument();
  });

  it("retries a failed send with the same key", async () => {
    const keys: string[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      keys.push(((await request.json()) as { idempotencyKey: string }).idempotencyKey);
      return HttpResponse.json({ message: "Số dư không đủ" }, { status: 400 });
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await sendWithCode(dialog);
    await within(dialog).findByRole("alert");
    await userEvent.click(within(dialog).getByRole("button", { name: "Gửi yêu cầu" }));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[1]).toBe(keys[0]);
  });

  it("goes back to the account step with the new total when the statement changed (5781), then sends the new amount with a new key", async () => {
    const posted: { amount: number; idempotencyKey: string }[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      posted.push((await request.json()) as { amount: number; idempotencyKey: string });
      return codeError("MERCHANT_WITHDRAWAL_STATEMENT_CHANGED", "Tổng tiền rút đã đổi thành 7.000.000");
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    const requests = balanceReturns(makeBalance({ readyAmount: 7_000_000, netReceived: 6_993_500 }));
    await sendWithCode(dialog);
    expect(await within(dialog).findByText("Tổng tiền rút đã đổi thành 7.000.000")).toBeInTheDocument();
    await waitFor(() => expect(requests).toEqual([subMerchantId]));
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await userEvent.click(await within(dialog).findByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);
    await waitFor(() => expect(posted).toHaveLength(2));
    expect(posted[0]?.amount).toBe(6_000_000);
    expect(posted[1]?.amount).toBe(7_000_000);
    expect(posted[1]?.idempotencyKey).not.toBe(posted[0]?.idempotencyKey);
  });

  it("returns to the account step and reads the Sub again when BE says it withdraws automatically (5782)", async () => {
    const message = "Sub-merchant đang ở chế độ quyết toán tự động; hệ thống tự tạo lệnh rút theo chu kỳ";
    mswServer.use(http.post(base, () => codeError("5782", message)));
    const requests = balanceReturns();
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    const before = requests.length;
    await sendWithCode(dialog);
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toBeInTheDocument();
    await waitFor(() => expect(requests.length).toBeGreaterThan(before));
  });

  it("keeps the code step and shows the BE message while a freeze is pending (5798)", async () => {
    const message = "Sub-merchant đang có lệnh đóng băng chờ xử lý; vui lòng thử lại sau ít phút";
    mswServer.use(http.post(base, () => codeError("5798", message)));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await sendWithCode(dialog);
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Gửi yêu cầu" })).toBeInTheDocument();
  });

  it("returns to the account step when nothing is ready any more (5780)", async () => {
    mswServer.use(http.post(base, () => codeError("5780", "Không có khoản nào sẵn sàng để rút")));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await sendWithCode(dialog);
    expect(await within(dialog).findByText("Không có khoản nào sẵn sàng để rút")).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: /Sub-merchant/ })).toBeInTheDocument();
  });
});

describe("create withdrawal modal: zero net payout", () => {
  it("warns, needs the checkbox before a code is requested, and sends confirmZeroNet", async () => {
    balanceReturns(makeBalance({ netReceived: 0, setoff: 5_994_500, zeroNet: true }));
    const challenged = vi.fn();
    const bodies: unknown[] = [];
    mswServer.use(
      http.post(`${base}/otp-challenge`, () => {
        challenged();
        return HttpResponse.json(challenge);
      }),
      http.post(base, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(makeWithdrawal(), { status: 201 });
      }),
    );
    renderContainer();
    const dialog = await openCreateModal();
    await goToReview(dialog);
    expect(within(dialog).getByText(/Số tiền thực nhận bằng 0/)).toBeInTheDocument();
    const next = within(dialog).getByRole("button", { name: "Tiếp tục" });
    expect(next).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Tôi hiểu/ }));
    expect(next).toBeEnabled();
    await userEvent.click(next);
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);
    await screen.findByRole("heading", { name: "Đã gửi yêu cầu rút tiền" });
    expect(challenged).toHaveBeenCalledTimes(1);
    expect(bodies[0]).toMatchObject({ confirmZeroNet: true, amount: 6_000_000 });
  });

  it("explains that the whole amount goes to the escrow and what is still missing", async () => {
    balanceReturns(makeBalance({ readyAmount: 1_568, setoff: 1_568, fee: 0, netReceived: 0, zeroNet: true,
      escrowShortfallBefore: 5_680, escrowShortfallAfter: 4_112, minimumAmount: null }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToReview(dialog);
    expect(within(dialog).getByText(
      "Toàn bộ 1.568 vnđ dùng để bù ký quỹ. Không có tiền chuyển về tài khoản. Ký quỹ còn thiếu 4.112 vnđ sẽ được cấn ở lần rút sau.",
    )).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
    expect(within(dialog).getByRole("checkbox", { name: /Tôi hiểu/ })).toBeInTheDocument();
  });

  it("does not send confirmZeroNet when the net is not zero", async () => {
    const bodies: unknown[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(makeWithdrawal(), { status: 201 });
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await sendWithCode(dialog);
    await screen.findByRole("heading", { name: "Đã gửi yêu cầu rút tiền" });
    expect(bodies[0]).not.toHaveProperty("confirmZeroNet");
  });

  it("asks again on the review step when BE answers 5760, then sends confirmZeroNet", async () => {
    const bodies: Record<string, unknown>[] = [];
    mswServer.use(http.post(base, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      bodies.push(body);
      return body.confirmZeroNet
        ? HttpResponse.json(makeWithdrawal(), { status: 201 })
        : codeError("MERCHANT_WITHDRAWAL_ZERO_NET_CONFIRMATION", "Thực nhận bằng 0, cần xác nhận");
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    await sendWithCode(dialog);
    expect(await within(dialog).findByText(/Số tiền thực nhận bằng 0/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Tôi hiểu/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);
    await screen.findByRole("heading", { name: "Đã gửi yêu cầu rút tiền" });
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).not.toHaveProperty("confirmZeroNet");
    expect(bodies[1]).toMatchObject({ confirmZeroNet: true });
  });
});

describe("withdrawal detail modal", () => {
  it("shows the progress and what the status means, and is read-only", async () => {
    mswServer.use(http.get(`${base}/${pending.id}`, () => HttpResponse.json(pending)));
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết yêu cầu rút tiền WD2601/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("list", { name: "Tiến trình yêu cầu" })).toBeInTheDocument();
    expect(within(dialog).getByText(/chờ người có thẩm quyền/)).toBeInTheDocument();
    expect(within(dialog).getByText(/xxxx1789/)).toBeInTheDocument();
    const names = within(dialog).getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent);
    expect(names.every((name) => /Đóng|Close|Sao chép/i.test(name ?? ""))).toBe(true);
  });

  it("shows the retired RECONCILIATION_REQUIRED as processing (alias chuyển tiếp)", async () => {
    const stuck = makeWithdrawal({ status: "RECONCILIATION_REQUIRED" });
    listReturns([stuck]);
    mswServer.use(http.get(`${base}/${stuck.id}`, () => HttpResponse.json(stuck)));
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết yêu cầu rút tiền WD2601/ }));
    expect(await screen.findByText(/Hệ thống đang gửi lệnh chuyển sang ngân hàng/)).toBeInTheDocument();
    expect(screen.queryByText("Cần đối soát")).not.toBeInTheDocument();
  });
});

// GĐ6 Task 6.11: chọn nguồn tiền (ngăn) khi rút, cột "Loại lệnh", lọc theo nguồn.
const pocketView = (pocket: "WALLET" | "OTHER", overrides: Record<string, unknown> = {}) => ({
  pocket,
  orderLabel: pocket === "WALLET" ? "Yêu cầu chi tiền" : "Lệnh rút",
  balanceLabel: pocket === "WALLET" ? "Số dư thu hộ ví" : "Số dư thu-chi hộ khác",
  available: pocket === "WALLET" ? 3_000_000 : 2_000_000,
  readyAmount: pocket === "WALLET" ? 3_000_000 : 2_000_000,
  withdrawableAmount: pocket === "WALLET" ? 3_000_000 : 1_500_000,
  setoff: 0, fee: 5_500, netReceived: pocket === "WALLET" ? 2_994_500 : 1_494_500, zeroNet: false,
  escrowShortfallBefore: null, escrowShortfallAfter: null, blocker: null, blockerMessage: null,
  disbursementReserved: pocket === "OTHER" ? 100_000 : null,
  overdraft: pocket === "OTHER" ? 500_000 : null,
  displayBalance: pocket === "OTHER" ? 1_500_000 : null,
  ...overrides,
});

/** BE mới: không hỏi ngăn → số cũ + hai ngăn; hỏi một ngăn → số cấp trên là của ngăn đó. Ghi lại ngăn của mỗi lần hỏi. */
function pocketBalanceReturns(views: Record<string, Record<string, unknown>> = { WALLET: pocketView("WALLET"), OTHER: pocketView("OTHER") }) {
  const asked: (string | null)[] = [];
  mswServer.use(http.get(`${base}/balance`, ({ request }) => {
    const pocket = new URL(request.url).searchParams.get("pocket");
    asked.push(pocket);
    const view = pocket ? views[pocket] : undefined;
    return HttpResponse.json(makeBalance({
      pockets: views,
      ...(view ? {
        pocket, readyAmount: view.withdrawableAmount, setoff: view.setoff, fee: view.fee, netReceived: view.netReceived,
        zeroNet: view.zeroNet, blocker: view.blocker, blockerMessage: view.blockerMessage,
      } : {}),
    }));
  }));
  return asked;
}

describe("withdrawal pockets (GĐ6)", () => {
  it("showsFundsInsideTheOtherPocketWithdrawable (CC-02)", async () => {
    pocketBalanceReturns({ WALLET: pocketView("WALLET"), OTHER: pocketView("OTHER", { fundsAmount: 400_000 }) });
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    const other = await within(dialog).findByRole("radio", { name: /Số dư thu-chi hộ khác/ });
    expect(other).toHaveTextContent("Gồm tiền nạp và hoàn trả");
    expect(other).toHaveTextContent("400.000");
    expect(within(dialog).getByRole("radio", { name: /Số dư thu hộ ví/ })).not.toHaveTextContent("Gồm tiền nạp và hoàn trả");
  });

  it("showsTwoPocketChoicesWithWithdrawableAmounts", async () => {
    pocketBalanceReturns();
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    const wallet = await within(dialog).findByRole("radio", { name: /Số dư thu hộ ví/ });
    const other = within(dialog).getByRole("radio", { name: /Số dư thu-chi hộ khác/ });
    expect(wallet).toHaveTextContent("Yêu cầu chi tiền");
    expect(wallet).toHaveTextContent("3.000.000");
    expect(other).toHaveTextContent("Lệnh rút");
    expect(other).toHaveTextContent("1.500.000");
    // Ngăn khác: tiền đang giữ cho chi hộ và dư nợ Trả sau.
    expect(other).toHaveTextContent("Đang giữ cho chi hộ");
    expect(other).toHaveTextContent("100.000");
    expect(other).toHaveTextContent("Dư nợ Trả sau");
    expect(other).toHaveTextContent("500.000");
    expect(wallet).not.toHaveTextContent("Dư nợ Trả sau");
    // Chưa chọn nguồn thì chưa đi tiếp và chưa hiện số cũ của cả Sub.
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
    expect(within(dialog).queryByRole("region", { name: "Số tiền sẵn sàng rút" })).not.toBeInTheDocument();
  });

  it("shows a negative display balance of the other pocket", async () => {
    pocketBalanceReturns({ WALLET: pocketView("WALLET"), OTHER: pocketView("OTHER", { displayBalance: -200_000, withdrawableAmount: 0 }) });
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    const other = await within(dialog).findByRole("radio", { name: /Số dư thu-chi hộ khác/ });
    expect(other).toHaveTextContent("-200.000");
  });

  it("pocketWithNothingToWithdrawDisabledWithBackendMessage", async () => {
    pocketBalanceReturns({
      WALLET: pocketView("WALLET", { withdrawableAmount: 0 }),
      OTHER: pocketView("OTHER", { withdrawableAmount: 0, blocker: "NOTHING_READY", blockerMessage: "Không có khoản nào sẵn sàng rút ở ngăn này" }),
    });
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    const wallet = await within(dialog).findByRole("radio", { name: /Số dư thu hộ ví/ });
    const other = within(dialog).getByRole("radio", { name: /Số dư thu-chi hộ khác/ });
    expect(wallet).toHaveAttribute("aria-disabled", "true");
    expect(other).toHaveAttribute("aria-disabled", "true");
    expect(wallet).toHaveTextContent("Chưa có khoản nào sẵn sàng để rút");
    expect(other).toHaveTextContent("Không có khoản nào sẵn sàng rút ở ngăn này");
  });

  it("overdraftBlockerShownOnOtherPocket", async () => {
    const message = "Số dư thu-chi hộ khác đang dùng để bù dư nợ Trả sau, chưa thể rút";
    pocketBalanceReturns({
      WALLET: pocketView("WALLET"),
      OTHER: pocketView("OTHER", { withdrawableAmount: 0, blocker: "OVERDRAFT_OUTSTANDING", blockerMessage: message }),
    });
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    const other = await within(dialog).findByRole("radio", { name: /Số dư thu-chi hộ khác/ });
    expect(other).toHaveAttribute("aria-disabled", "true");
    expect(other).toHaveTextContent(message);
    expect(within(dialog).getByRole("radio", { name: /Số dư thu hộ ví/ })).not.toHaveAttribute("aria-disabled", "true");
  });

  it("choosing a pocket asks the balance of that pocket and shows its figures", async () => {
    const asked = pocketBalanceReturns();
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu-chi hộ khác/ }));
    const panel = await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    expect(within(panel).getByText(/1\.500\.000/)).toBeInTheDocument();
    expect(asked).toContain("OTHER");
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeEnabled();
  });

  it("switchingPocketRefetchesBalanceAndResetsOtp", async () => {
    const asked = pocketBalanceReturns();
    const otpBodies: Record<string, unknown>[] = [];
    mswServer.use(http.post(`${base}/otp-challenge`, async ({ request }) => {
      otpBodies.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({ ...challenge, otpSessionId: `session-${otpBodies.length}` });
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu hộ ví/ }));
    await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByText(/xxxx1789/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    // Quay lại bước 1 và đổi nguồn: số dư đọc lại theo ngăn mới, mã OTP đã phát cho ngăn cũ không còn dùng.
    await userEvent.click(within(dialog).getByRole("button", { name: "Quay lại" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Quay lại" }));
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu-chi hộ khác/ }));
    await waitFor(() => expect(asked).toContain("OTHER"));
    await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByText(/xxxx1789/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    expect(otpBodies.map((body) => body.pocket)).toEqual(["WALLET", "OTHER"]);
    expect(otpBodies[1]).toMatchObject({ amount: 1_500_000 });
  });

  it("otpRequestedForChosenPocket, and the request carries the same pocket", async () => {
    pocketBalanceReturns();
    const otpBodies: unknown[] = [];
    const createBodies: unknown[] = [];
    mswServer.use(
      http.post(`${base}/otp-challenge`, async ({ request }) => {
        otpBodies.push(await request.json());
        return HttpResponse.json(challenge);
      }),
      http.post(base, async ({ request }) => {
        createBodies.push(await request.json());
        return HttpResponse.json(makeWithdrawal({ amount: 1_500_000, pocket: "OTHER", pocketLabel: "Lệnh rút" }), { status: 201 });
      }),
    );
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu-chi hộ khác/ }));
    await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByText(/xxxx1789/);
    // Cấn trừ ký quỹ tính lại khi tạo lệnh: ghi chú ở bước xem lại, cùng tên nguồn đã chọn.
    expect(within(dialog).getByText(/Cấn trừ ký quỹ tính lại khi tạo lệnh/)).toBeInTheDocument();
    expect(within(dialog).getByText("Số dư thu-chi hộ khác")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);
    await screen.findByRole("heading", { name: "Đã gửi yêu cầu rút tiền" });
    expect(otpBodies).toEqual([{ subMerchantId, bankAccountId: bankOption.id, amount: 1_500_000, pocket: "OTHER" }]);
    expect(createBodies[0]).toMatchObject({ subMerchantId, amount: 1_500_000, pocket: "OTHER" });
  });

  it("a new Sub starts without a chosen pocket", async () => {
    pocketBalanceReturns();
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu hộ ví/ }));
    await pickSub(dialog, /SUB2/);
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled());
    expect(within(dialog).queryByRole("region", { name: "Số tiền sẵn sàng rút" })).not.toBeInTheDocument();
  });

  it("an older BE without pockets shows no choice and sends no pocket", async () => {
    const otpBodies: unknown[] = [];
    mswServer.use(http.post(`${base}/otp-challenge`, async ({ request }) => {
      otpBodies.push(await request.json());
      return HttpResponse.json(challenge);
    }));
    renderContainer();
    const dialog = await openCreateModal();
    await goToCode(dialog);
    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument();
    expect(otpBodies).toEqual([{ subMerchantId, bankAccountId: bankOption.id, amount: 6_000_000 }]);
  });

  it("goes back to the first step and shows the BE message when the other pocket pays an overdraft (6331)", async () => {
    pocketBalanceReturns();
    mswServer.use(http.post(base, () => codeError("6331", "Số dư thu-chi hộ khác đang dùng để bù dư nợ Trả sau, chưa thể rút")));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu-chi hộ khác/ }));
    await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByText(/xxxx1789/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);
    expect(await within(dialog).findByText(/bù dư nợ Trả sau, chưa thể rút/)).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: /Số dư thu-chi hộ khác/ })).toBeInTheDocument();
  });

  it("listShowsOrderTypeColumn: pocketLabel, and a dash for an old request", async () => {
    listReturns([
      makeWithdrawal({ pocket: "WALLET", pocketLabel: "Yêu cầu chi tiền" }),
      makeWithdrawal({ id: "55555555-5555-4555-8555-555555555555", transactionCode: "WD2602" }),
    ]);
    renderContainer();
    const withPocket = (await screen.findByText("WD2601")).closest("tr") as HTMLElement;
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toContain("Loại lệnh");
    expect(within(withPocket).getByText("Yêu cầu chi tiền")).toBeInTheDocument();
    const legacy = screen.getByText("WD2602").closest("tr") as HTMLElement;
    expect(within(legacy).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("filters the list by source and puts it in the URL", async () => {
    renderContainer();
    await screen.findByText("WD2601");
    await userEvent.click(screen.getByRole("combobox", { name: /Nguồn tiền/ }));
    await userEvent.click(await screen.findByRole("option", { name: /Số dư thu hộ ví/ }));
    await userEvent.click(screen.getByRole("button", { name: /Tìm kiếm/ }));
    expect(push).toHaveBeenCalledWith(expect.stringContaining("pocket=WALLET"));
  });

  it("shows the source of a request in its detail", async () => {
    listReturns([makeWithdrawal({ pocket: "OTHER", pocketLabel: "Lệnh rút" })]);
    renderContainer();
    await userEvent.click(await screen.findByRole("button", { name: /Xem chi tiết yêu cầu rút tiền/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Nguồn tiền")).toBeInTheDocument();
    expect(within(dialog).getByText("Số dư thu-chi hộ khác")).toBeInTheDocument();
  });
});

// C1 + C2 + C3: Rút theo số tiền (custom amount), Rút đến ngày tách 1–2 lệnh/1 OTP, thứ tự phí trước ký quỹ, Master/Sub khóa.
describe("C1 + C2 + C3 withdrawal portal flows", () => {
  const makePreview = (overrides: Record<string, unknown> = {}) => ({
    cutoffDate: "2026-12-03",
    lineCount: 2,
    orderAmount: 1_000_000,
    setoff: 200_000,
    fee: 5_500,
    netReceived: 794_500,
    shortfallAfter: 0,
    setoffEnabled: true,
    zeroNet: false,
    pocket: "WALLET",
    withdrawCap: 3_000_000,
    fundsAmount: 0,
    fundCount: 0,
    withdrawalMode: "BY_AMOUNT",
    grossAmount: 1_000_000,
    feeAmount: 5_500,
    escrowSetoffAmount: 200_000,
    netPayoutAmount: 794_500,
    requiresZeroPayoutConfirmation: false,
    availableAmount: 3_000_000,
    ...overrides,
  });

  it("C1 BY_AMOUNT: nhập số tiền tùy chỉnh gọi /preview theo thứ tự C2, rồi gửi withdrawalMode=BY_AMOUNT", async () => {
    pocketBalanceReturns();
    const previewQueries: Record<string, string>[] = [];
    const createBodies: unknown[] = [];
    mswServer.use(
      http.get(`${base}/preview`, ({ request }) => {
        previewQueries.push(Object.fromEntries(new URL(request.url).searchParams));
        return HttpResponse.json(makePreview());
      }),
      http.post(base, async ({ request }) => {
        createBodies.push(await request.json());
        return HttpResponse.json(
          makeWithdrawal({ amount: 1_000_000, fee: 5_500, setoffAmount: 200_000, netReceived: 794_500, pocket: "WALLET", withdrawalMode: "BY_AMOUNT" }),
          { status: 201 },
        );
      }),
    );

    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu hộ ví/ }));
    const amountInput = await within(dialog).findByRole("textbox", { name: /Số tiền muốn rút/ });
    await userEvent.clear(amountInput);
    await userEvent.type(amountInput, "1000000");

    const panel = await within(dialog).findByRole("region", { name: "Số tiền sẵn sàng rút" });
    await within(panel).findByText("794.500 vnđ");
    expect(previewQueries.at(-1)).toMatchObject({
      subMerchantId,
      withdrawalMode: "BY_AMOUNT",
      amount: "1000000",
      pocket: "WALLET",
    });

    // Kiểm tra thứ tự C2 trong panel: Phí rút tạm tính đứng trước Cấn trừ ký quỹ.
    const labels = Array.from(panel.querySelectorAll("dt")).map((el) => el.textContent);
    expect(labels.indexOf("Phí rút tạm tính")).toBeLessThan(labels.indexOf("Cấn trừ ký quỹ"));

    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    expect(await within(dialog).findByText(/sau phí rút 5\.500 vnđ và cấn trừ ký quỹ 200\.000 vnđ/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);
    await screen.findByRole("heading", { name: "Đã gửi yêu cầu rút tiền" });
    expect(createBodies[0]).toMatchObject({
      subMerchantId,
      pocket: "WALLET",
      withdrawalMode: "BY_AMOUNT",
      amount: 1_000_000,
    });
  });

  // Gõ liên tục không gọi /preview ở mỗi phím: chỉ hỏi khi số tiền đứng yên (debounce ~300ms).
  it("C1 BY_AMOUNT: chỉ hỏi /preview cho số tiền cuối cùng sau khi ngừng gõ", async () => {
    pocketBalanceReturns();
    const amounts: (string | null)[] = [];
    mswServer.use(http.get(`${base}/preview`, ({ request }) => {
      amounts.push(new URL(request.url).searchParams.get("amount"));
      return HttpResponse.json(makePreview());
    }));
    const user = userEvent.setup({ delay: null });
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await user.click(await within(dialog).findByRole("radio", { name: /Số dư thu hộ ví/ }));
    const amountInput = await within(dialog).findByRole("textbox", { name: /Số tiền muốn rút/ });
    await user.clear(amountInput);
    await user.type(amountInput, "1000000");
    await within(dialog).findByText("794.500 vnđ");
    expect(amounts).toEqual(["1000000"]);
  });

  it("C1 BY_AMOUNT: chặn nhập số tiền vượt quá khả dụng nguồn và hiện lỗi 6473 từ BE", async () => {
    pocketBalanceReturns();
    mswServer.use(http.get(`${base}/preview`, () => HttpResponse.json(makePreview())));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Số dư thu hộ ví/ }));
    const amountInput = await within(dialog).findByRole("textbox", { name: /Số tiền muốn rút/ });
    await userEvent.clear(amountInput);
    await userEvent.type(amountInput, "5000000");
    expect(await within(dialog).findByText(/vượt quá số dư khả dụng 3\.000\.000 vnđ/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("C1 BY_CUTOFF_DATE: xem trước tách 2 lệnh + skippedPockets, xác thực 1 OTP tạo đồng thời 2 lệnh", async () => {
    pocketBalanceReturns();
    const otpBodies: unknown[] = [];
    const batchBodies: unknown[] = [];
    mswServer.use(
      http.get(`${base}/cutoff-preview`, () =>
        HttpResponse.json({
          merchantId,
          subMerchantId,
          cutoffDate: "2026-12-03",
          totalOrderCount: 2,
          totalGrossAmount: 3_500_000,
          anyRequiresZeroPayoutConfirmation: false,
          orders: [
            makePreview({ pocket: "WALLET", withdrawalMode: "BY_CUTOFF_DATE", grossAmount: 2_000_000, feeAmount: 5_500, escrowSetoffAmount: 500_000, netPayoutAmount: 1_494_500 }),
            makePreview({ pocket: "OTHER", withdrawalMode: "BY_CUTOFF_DATE", grossAmount: 1_500_000, feeAmount: 5_500, escrowSetoffAmount: 0, netPayoutAmount: 1_494_500 }),
          ],
          skippedPockets: [],
        }),
      ),
      http.post(`${base}/cutoff-otp-challenge`, async ({ request }) => {
        otpBodies.push(await request.json());
        return HttpResponse.json(challenge);
      }),
      http.post(`${base}/by-cutoff-date`, async ({ request }) => {
        batchBodies.push(await request.json());
        return HttpResponse.json(
          {
            cutoffDate: "2026-12-03",
            orderCount: 2,
            totalGrossAmount: 3_500_000,
            orders: [
              makeWithdrawal({ id: "aaaaaaa1-1111-4111-8111-111111111111", transactionCode: "WD-W1", pocket: "WALLET", pocketLabel: "Yêu cầu chi tiền", amount: 2_000_000 }),
              makeWithdrawal({ id: "aaaaaaa2-2222-4222-8222-222222222222", transactionCode: "WD-O1", pocket: "OTHER", pocketLabel: "Lệnh rút", amount: 1_500_000 }),
            ],
          },
          { status: 201 },
        );
      }),
    );

    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("tab", { name: "Rút đến ngày" }));

    expect(await within(dialog).findByText("Yêu cầu chi tiền")).toBeInTheDocument();
    expect(within(dialog).getByText("Lệnh rút")).toBeInTheDocument();
    expect(within(dialog).getByText(/Tổng rút 3\.500\.000 vnđ/)).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    expect(await within(dialog).findByText(/xác thực bằng 1 mã OTP/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);

    expect(await screen.findByRole("heading", { name: "Đã gửi 2 yêu cầu rút tiền" })).toBeInTheDocument();
    expect(within(dialog).getByText("WD-W1")).toBeInTheDocument();
    expect(within(dialog).getByText("WD-O1")).toBeInTheDocument();
    expect(otpBodies).toEqual([{
      subMerchantId,
      bankAccountId: bankOption.id,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
    }]);
    expect(batchBodies[0]).toMatchObject({
      subMerchantId,
      cutoffDate: "2026-12-03",
      walletAmount: 2_000_000,
      otherAmount: 1_500_000,
      otp: { otpSessionId: "session-1", otp: "123456" },
    });
  });

  it("C1 + C2 BY_CUTOFF_DATE: hiện skippedPockets và bắt tick xác nhận riêng khi có lệnh thực nhận bằng 0", async () => {
    pocketBalanceReturns();
    const batchBodies: unknown[] = [];
    mswServer.use(
      http.get(`${base}/cutoff-preview`, () =>
        HttpResponse.json({
          merchantId,
          subMerchantId,
          cutoffDate: "2026-12-03",
          totalOrderCount: 1,
          totalGrossAmount: 500_000,
          anyRequiresZeroPayoutConfirmation: true,
          orders: [
            makePreview({
              pocket: "WALLET",
              withdrawalMode: "BY_CUTOFF_DATE",
              grossAmount: 500_000,
              feeAmount: 5_500,
              escrowSetoffAmount: 494_500,
              netPayoutAmount: 0,
              zeroNet: true,
              requiresZeroPayoutConfirmation: true,
            }),
          ],
          skippedPockets: [
            { pocket: "OTHER", pocketLabel: "Số dư thu-chi hộ khác", reasonCode: "NOTHING_READY", reasonMessage: "Không có khoản sẵn sàng đến ngày chốt" },
          ],
        }),
      ),
      http.post(`${base}/cutoff-otp-challenge`, () => HttpResponse.json(challenge)),
      http.post(`${base}/by-cutoff-date`, async ({ request }) => {
        batchBodies.push(await request.json());
        return HttpResponse.json(
          { cutoffDate: "2026-12-03", orderCount: 1, totalGrossAmount: 500_000, orders: [makeWithdrawal({ amount: 500_000, netReceived: 0 })] },
          { status: 201 },
        );
      }),
    );

    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    await userEvent.click(await within(dialog).findByRole("tab", { name: "Rút đến ngày" }));

    expect(await within(dialog).findByText(/Không có khoản sẵn sàng đến ngày chốt/)).toBeInTheDocument();
    expect(within(dialog).getByText("Thực nhận bằng 0")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục" }));

    const next = within(dialog).getByRole("button", { name: "Tiếp tục" });
    expect(next).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Tôi hiểu/ }));
    expect(next).toBeEnabled();
    await userEvent.click(next);
    await within(dialog).findByRole("textbox", { name: "Digit 1 of 6" });
    await sendWithCode(dialog);
    await screen.findByRole("heading", { name: "Đã gửi yêu cầu rút tiền" });
    expect(batchBodies[0]).toMatchObject({ confirmZeroNet: true, walletAmount: 500_000 });
  });

  it.each([
    ["6470", "Merchant chính đang bị khóa nên không thể tạo lệnh rút tiền"],
    ["6471", "Điểm bán đang bị khóa nên không thể tạo lệnh rút tiền"],
    ["6472", "Điểm bán đã chấm dứt hoạt động nên không thể tạo lệnh rút tiền"],
    ["5902", "Merchant chính đã chấm dứt hoạt động nên không thể tạo lệnh rút tiền"],
  ])("C3: hiện nguyên văn câu tiếng Việt từ BE cho mã %s, không có nút Thử lại và chặn đi tiếp", async (code, message) => {
    mswServer.use(http.get(`${base}/balance`, () => codeError(code, message)));
    renderContainer();
    const dialog = await openCreateModal();
    await pickSub(dialog);
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Thử lại" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });
});
