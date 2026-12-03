import type { BankAccount } from "@/features/bank-accounts/types";
import { bankDisplayName } from "@/features/bank-accounts/utils/bank-mapper";
import { EMPTY_VALUE, POCKET_ORDER_LABELS, POCKET_SOURCE_LABELS } from "../constants/Withdrawal.constants";
import type {
  Withdrawal,
  WithdrawalCreateBody,
  WithdrawalCutoffCreateBody,
  WithdrawalPocket,
  WithdrawalPreview,
  WithdrawalStatus,
} from "../schemas/withdrawal.schema";
import type { WithdrawalReceivingAccount } from "../types/types";

/** The portal only creates requests; a PENDING one still waits for the checker. */
export function isAwaitingApproval(status: WithdrawalStatus): boolean {
  return status === "PENDING";
}

export type WithdrawalBreakdown = {
  /** Escrow setoff, inside the amount. */
  setoff: number;
  fee: number | null;
  /** What reaches the bank account; null while the fee is unknown and BE sent no net. */
  net: number | null;
  /** Only for an old ADD_ON request, whose wallet was charged amount + fee; null for every Sub request. */
  totalDebit: number | null;
};

/**
 * Cách tách số tiền của một lệnh rút theo C2 (SRS 5 FR-MER-WITHDRAW-07):
 * - Lệnh DEDUCT (mọi lệnh Sub): phí F tính trên toàn bộ số tiền rút G trước, sau đó cấn trừ ký quỹ
 *   Q = min(thiếu ký quỹ H, G − F), thực nhận B = G − F − Q. Không cộng thêm phí vào tổng trừ ví.
 * - Lệnh cũ ADD_ON: phí thu ngoài số rút, giữ `totalDebit = amount + fee`.
 * Giá trị `netReceived` do BE trả về luôn được ưu tiên.
 */
export function withdrawalBreakdown(
  withdrawal: Pick<Withdrawal, "amount" | "fee" | "setoffAmount" | "netReceived" | "payoutFeeMode">,
): WithdrawalBreakdown {
  const { amount, fee, setoffAmount: setoff, payoutFeeMode } = withdrawal;
  const addOn = payoutFeeMode === "ADD_ON";
  const computed = addOn ? amount - setoff : fee === null ? null : amount - fee - setoff;
  return {
    setoff,
    fee,
    net: withdrawal.netReceived ?? computed,
    totalDebit: addOn && fee !== null ? amount + fee : null,
  };
}

/**
 * BE reads merchant, bank and account holder from the stored account, so only these fields leave the browser. SRS v2:
 * the Sub names the request (an account may serve several Subs); the account id is sent only when known.
 */
export function toWithdrawalCreateRequest(body: WithdrawalCreateBody) {
  return {
    subMerchantId: body.subMerchantId,
    ...(body.bankAccountId ? { bankAccountId: body.bankAccountId } : {}),
    ...(body.pocket ? { pocket: body.pocket } : {}),
    ...(body.withdrawalMode ? { withdrawalMode: body.withdrawalMode } : {}),
    ...(body.cutoffDate ? { cutoffDate: body.cutoffDate } : {}),
    amount: body.amount,
    idempotencyKey: body.idempotencyKey,
    sensitiveOtp: body.otp,
    ...(body.reason ? { reason: body.reason } : {}),
    ...(body.confirmZeroNet ? { confirmZeroNet: true } : {}),
  };
}

/**
 * C1: chuyển đổi body BFF sang payload BE cho `POST /by-cutoff-date` (đổi `otp` sang `sensitiveOtp`,
 * chỉ gửi các trường tùy chọn khi có giá trị).
 */
export function toWithdrawalCutoffCreateRequest(body: WithdrawalCutoffCreateBody) {
  return {
    subMerchantId: body.subMerchantId,
    ...(body.bankAccountId ? { bankAccountId: body.bankAccountId } : {}),
    ...(body.cutoffDate ? { cutoffDate: body.cutoffDate } : {}),
    ...(body.walletAmount !== undefined ? { walletAmount: body.walletAmount } : {}),
    ...(body.otherAmount !== undefined ? { otherAmount: body.otherAmount } : {}),
    ...(body.reason ? { reason: body.reason } : {}),
    idempotencyKey: body.idempotencyKey,
    sensitiveOtp: body.otp,
    ...(body.confirmZeroNet ? { confirmZeroNet: true } : {}),
  };
}

/** Trích cặp `walletAmount` / `otherAmount` từ danh sách lệnh xem trước "Rút đến ngày" để gắn vào OTP và lệnh tạo. */
export function cutoffOrderAmounts(
  orders: readonly Pick<WithdrawalPreview, "pocket" | "grossAmount">[],
): { walletAmount?: number; otherAmount?: number } {
  const wallet = orders.find((order) => order.pocket === "WALLET");
  const other = orders.find((order) => order.pocket === "OTHER");
  return {
    ...(wallet && wallet.grossAmount > 0 ? { walletAmount: wallet.grossAmount } : {}),
    ...(other && other.grossAmount > 0 ? { otherAmount: other.grossAmount } : {}),
  };
}

/**
 * The account shown (not chosen) in the create form. SRS v2 drops every FE check on the account state: a pending
 * account pays out, and a locked one is refused by BE (5738) with a Vietnamese message the screen shows as is.
 */
export function toReceivingAccount(
  account: Pick<BankAccount, "id" | "bankCode" | "accountNumber" | "accountName" | "accountStatus">,
): WithdrawalReceivingAccount {
  return {
    id: account.id,
    bankCode: account.bankCode,
    accountNumberMasked: account.accountNumber,
    accountName: account.accountName,
    accountStatus: account.accountStatus,
  };
}

type TitledWithdrawal = Pick<Withdrawal, "transactionCode" | "bankCode" | "bankAccountMasked">;

/** How a request is named in actions and dialogs: its code once issued, otherwise bank and masked number. */
export function withdrawalTitle(withdrawal: TitledWithdrawal): string {
  const bank = `${bankDisplayName(withdrawal.bankCode)} ${withdrawal.bankAccountMasked}`;
  return withdrawal.transactionCode ?? bank;
}

/**
 * Cột "Loại lệnh": tên BE gửi theo ngăn ("Yêu cầu chi tiền" / "Lệnh rút"). Lệnh trước GĐ6 không có ngăn nên hiện dấu "—"
 * (không đoán), BE gửi ngăn mà thiếu tên thì dùng tên FE biết.
 */
export function orderTypeLabel(withdrawal: Pick<Withdrawal, "pocket" | "pocketLabel">): string {
  const label = withdrawal.pocketLabel?.trim();
  if (label) return label;
  return withdrawal.pocket ? POCKET_ORDER_LABELS[withdrawal.pocket] : EMPTY_VALUE;
}

/** Dòng "Nguồn tiền" của chi tiết lệnh: tên ngăn tiền đã bị trừ; lệnh cũ không phân nguồn hiện "—". */
export function pocketSourceLabel(pocket: WithdrawalPocket | null): string {
  return pocket ? POCKET_SOURCE_LABELS[pocket] : EMPTY_VALUE;
}
