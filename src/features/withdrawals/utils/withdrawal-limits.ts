import { formatAmount } from "@/lib/utils/helper";
import type { PocketWithdrawalView, WithdrawalBalance } from "../schemas/withdrawal.schema";

type Limits = Pick<
  WithdrawalBalance,
  "readyAmount" | "dailyLimitRemaining" | "dailyCountRemaining" | "minimumAmount" | "maximumAmount"
> & Partial<Pick<WithdrawalBalance, "automaticSettlement" | "blocker" | "blockerMessage" | "netReceived">>;

/** Không có khoản nào để rút (cũng là câu của từng nguồn tiền khi ngăn trống). */
export const NOTHING_READY_BLOCKER = "Chưa có khoản nào sẵn sàng để rút";

/** BE `FEE_EXCEEDS_REMAINDER`: after the escrow setoff, what is left cannot pay the withdrawal fee; BE refuses the request. */
export const FEE_EXCEEDS_REMAINDER_BLOCKER = "Số tiền còn lại sau cấn trừ ký quỹ không đủ trả phí rút";

/** Why a Sub in automatic settlement mode has no manual request; BE would refuse it with 5782. */
export const AUTOMATIC_SETTLEMENT_BLOCKER =
  "Điểm bán đang rút tự động theo chu kỳ: hệ thống tự tạo lệnh rút, không cần tạo lệnh rút thủ công.";

/**
 * Giải thích lý do thực nhận = 0 theo thứ tự C2 (phí F trên G trước, sau đó cấn trừ ký quỹ Q = min(H, G − F)).
 * Giữ câu giải thích rõ khi toàn bộ khoản rút dùng để bù ký quỹ hoặc khi gồm cả phí và cấn trừ.
 */
export function zeroNetExplanation(statement: {
  readyAmount: number;
  setoff: number;
  fee?: number;
  escrowShortfallAfter?: number | null;
}): string {
  const carried = statement.escrowShortfallAfter ?? 0;
  if (statement.setoff > 0 && statement.setoff >= statement.readyAmount) {
    return [
      `Toàn bộ ${formatAmount(statement.readyAmount)} dùng để bù ký quỹ.`,
      "Không có tiền chuyển về tài khoản.",
      carried > 0 ? `Ký quỹ còn thiếu ${formatAmount(carried)} sẽ được cấn ở lần rút sau.` : null,
    ].filter(Boolean).join(" ");
  }
  if (statement.setoff > 0 && (statement.fee ?? 0) > 0) {
    return [
      `Số tiền thực nhận bằng 0: toàn bộ ${formatAmount(statement.readyAmount)} được dùng để trả phí rút (${formatAmount(statement.fee ?? 0)}) và cấn trừ ký quỹ (${formatAmount(statement.setoff)}).`,
      "Bạn sẽ không nhận được tiền về tài khoản.",
      carried > 0 ? `Ký quỹ còn thiếu ${formatAmount(carried)} sẽ được cấn ở lần rút sau.` : null,
    ].filter(Boolean).join(" ");
  }
  return "Số tiền thực nhận bằng 0: toàn bộ khoản rút bị trừ phí hoặc cấn trừ ký quỹ, bạn sẽ không nhận được tiền về tài khoản.";
}

const PLAIN_DIGITS = /^\d+$/;
const GROUPED_WITH_DOTS = /^\d{1,3}(\.\d{3})+$/;
const GROUPED_WITH_COMMAS = /^\d{1,3}(,\d{3})+$/;

/**
 * C1: kiểm tra nhanh số tiền người dùng nhập ở chế độ "Rút theo số tiền" trước khi gọi `/preview`.
 * BE vẫn là nguồn quyết định cuối cùng (trả 6473 nếu vượt khả dụng tại thời điểm tạo).
 */
export function parseCustomWithdrawalAmount(raw: string): number | null {
  const trimmed = raw.trim();
  // Dấu `.` hoặc `,` chỉ được coi là dấu phân cách nghìn khi đúng nhóm 3 chữ số và dùng thống nhất một loại dấu.
  // Trước đây mọi dấu bị xoá nên "1,5" thành 15; nay "1,5", "1.50" trả null để form báo không phải số nguyên.
  if (!PLAIN_DIGITS.test(trimmed) && !GROUPED_WITH_DOTS.test(trimmed) && !GROUPED_WITH_COMMAS.test(trimmed)) return null;
  const digits = trimmed.replace(/[.,]/g, "");
  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  return parsed;
}

/** Thông báo lỗi tiếng Việt cho ô nhập số tiền ở chế độ "Rút theo số tiền"; null khi hợp lệ. */
export function customAmountError(raw: string, availableAmount: number): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "Vui lòng nhập số tiền cần rút";
  const parsed = parseCustomWithdrawalAmount(trimmed);
  if (parsed === null) return "Số tiền phải là số nguyên lớn hơn 0";
  if (availableAmount > 0 && parsed > availableAmount) {
    return `Số tiền rút vượt quá số dư khả dụng ${formatAmount(availableAmount)} của nguồn đã chọn`;
  }
  return null;
}

/**
 * The first reason the amount BE will carry (`readyAmount`) cannot be sent, in the words the merchant reads.
 * The amount is not editable, so this blocks the request instead of marking a field; BE still has the last word.
 */
export function withdrawalBlocker(balance: Limits | undefined): string | null {
  if (!balance) return null;
  // Checked first: no amount rule matters when manual requests are not accepted at all.
  if (balance.automaticSettlement) return AUTOMATIC_SETTLEMENT_BLOCKER;
  const { readyAmount } = balance;
  if (readyAmount <= 0) return NOTHING_READY_BLOCKER;
  // BE says up front that it would refuse the request (setoff leaves too little for the fee). An older BE that does not
  // send `blocker` shows the same case as a negative net. A net of exactly 0 is not blocked: it is confirmed on step 2.
  if (balance.blocker) return balance.blockerMessage || FEE_EXCEEDS_REMAINDER_BLOCKER;
  if (typeof balance.netReceived === "number" && balance.netReceived < 0) return FEE_EXCEEDS_REMAINDER_BLOCKER;
  if (balance.dailyCountRemaining !== null && balance.dailyCountRemaining <= 0) {
    return "Đã hết số lần rút trong ngày";
  }
  if (balance.minimumAmount !== null && readyAmount < balance.minimumAmount) {
    return `Số tiền sẵn sàng rút thấp hơn mức tối thiểu ${formatAmount(balance.minimumAmount)}`;
  }
  if (balance.maximumAmount !== null && readyAmount > balance.maximumAmount) {
    return `Số tiền sẵn sàng rút vượt mức tối đa mỗi lần ${formatAmount(balance.maximumAmount)}`;
  }
  if (balance.dailyLimitRemaining !== null && readyAmount > balance.dailyLimitRemaining) {
    return `Số tiền sẵn sàng rút vượt hạn mức rút còn lại hôm nay ${formatAmount(balance.dailyLimitRemaining)}`;
  }
  return null;
}

/**
 * Vì sao một nguồn tiền (ngăn) không chọn được, bằng câu merchant đọc; null = chọn được. BE đang chặn (`blocker`, ví dụ
 * dư nợ Trả sau phủ hết khả dụng) thì hiện nguyên câu của BE; không có gì để rút thì dùng câu chung của màn rút.
 */
export function pocketChoiceBlocker(
  view: Pick<PocketWithdrawalView, "withdrawableAmount" | "blocker" | "blockerMessage">,
): string | null {
  if (view.blocker) return view.blockerMessage || "Chưa thể rút từ nguồn tiền này";
  if (view.withdrawableAmount <= 0) return NOTHING_READY_BLOCKER;
  return null;
}
