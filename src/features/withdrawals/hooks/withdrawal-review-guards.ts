import type {
  WithdrawalBalance,
  WithdrawalCutoffPreview,
  WithdrawalPocket,
  WithdrawalPreview,
} from "../schemas/withdrawal.schema";
import { AUTOMATIC_SETTLEMENT_BLOCKER } from "../utils/withdrawal-limits";
import { statementFromBalance, statementFromPreview, type WithdrawalStatement } from "./use-withdrawal-create-helpers";

/**
 * Câu báo cho người dùng khi bấm Tiếp tục/Xác nhận mà luồng chưa đủ dữ liệu. Trước đây các nhánh này `return` im lặng
 * nên nút bấm "không phản hồi"; nay mỗi nhánh nói rõ cần làm gì.
 */
export const WITHDRAWAL_REVIEW_MESSAGES = {
  noAccount: "Sub-merchant chưa được gán tài khoản ngân hàng nhận tiền",
  needsPocket: "Vui lòng chọn nguồn tiền cần rút",
  previewNotReady: "Chưa có số liệu xem trước, vui lòng đợi tính xong hoặc thử lại",
  balanceNotReady: "Chưa tải được số dư rút tiền, vui lòng thử lại",
  feeUnknown: "Chưa tính được phí rút cho khoản này, vui lòng thử lại sau",
  cutoffEmpty: "Không có khoản nào đủ điều kiện rút đến ngày đã chọn",
  invalidRequest: "Thông tin lệnh rút không hợp lệ, vui lòng kiểm tra lại",
  reviewLost: "Số liệu xác nhận không còn, vui lòng quay lại bước 1 và kiểm tra lại",
  zeroNetUnconfirmed: "Vui lòng tick xác nhận đồng ý số tiền thực nhận bằng 0 trước khi tiếp tục",
  otpSessionLost: "Phiên OTP không còn hiệu lực, vui lòng bấm gửi lại mã",
} as const;

/** Kết quả kiểm tra trước khi sang bước xem lại: có bản chụp số liệu, hoặc câu lỗi hiển thị cho người dùng. */
export type ReviewOutcome<T> = { ok: true; value: T } | { ok: false; message: string };

const pass = <T>(value: T): ReviewOutcome<T> => ({ ok: true, value });
const fail = <T>(message: string): ReviewOutcome<T> => ({ ok: false, message });

export type SingleReviewInput = {
  needsPocket: boolean;
  hasAccount: boolean;
  blocker: string | null;
  amountError: string | null;
  /** Người dùng đang nhập số tiền tùy chỉnh: số liệu lấy từ `/preview` thay vì `/balance`. */
  isCustomAmountActive: boolean;
  /** Số tiền vừa gõ chưa qua debounce nên `/preview` chưa tính cho đúng số này. */
  isAmountSettling: boolean;
  preview: WithdrawalPreview | undefined;
  balance: WithdrawalBalance | undefined;
  pocket: WithdrawalPocket | null;
  hasPockets: boolean;
};

/** Dựng bản chụp 1 lệnh rút ("Rút theo số tiền") hoặc trả câu lỗi cho đúng lý do chưa đi tiếp được. */
export function resolveSingleReview(input: SingleReviewInput): ReviewOutcome<WithdrawalStatement> {
  if (input.needsPocket) return fail(WITHDRAWAL_REVIEW_MESSAGES.needsPocket);
  if (!input.hasAccount) return fail(WITHDRAWAL_REVIEW_MESSAGES.noAccount);
  if (input.blocker) return fail(input.blocker);
  if (input.amountError) return fail(input.amountError);
  if (input.isCustomAmountActive) {
    if (input.isAmountSettling || !input.preview) return fail(WITHDRAWAL_REVIEW_MESSAGES.previewNotReady);
    return pass(statementFromPreview(input.preview, input.pocket));
  }
  if (!input.balance) return fail(WITHDRAWAL_REVIEW_MESSAGES.balanceNotReady);
  // BE chưa trả phí/thực nhận (fee hoặc netReceived null): không cho đi tiếp với số liệu thiếu.
  const statement = statementFromBalance(input.balance, input.pocket, input.hasPockets);
  return statement ? pass(statement) : fail(WITHDRAWAL_REVIEW_MESSAGES.feeUnknown);
}

export type CutoffReviewInput = {
  hasAccount: boolean;
  isAutomatic: boolean;
  preview: WithdrawalCutoffPreview | undefined;
};

/** Kiểm tra chế độ "Rút đến ngày" trước khi sang bước xem lại 1–2 lệnh tách nguồn. */
export function resolveCutoffReview(input: CutoffReviewInput): ReviewOutcome<WithdrawalCutoffPreview> {
  if (input.isAutomatic) return fail(AUTOMATIC_SETTLEMENT_BLOCKER);
  if (!input.hasAccount) return fail(WITHDRAWAL_REVIEW_MESSAGES.noAccount);
  if (!input.preview) return fail(WITHDRAWAL_REVIEW_MESSAGES.previewNotReady);
  if (input.preview.orders.length === 0) return fail(WITHDRAWAL_REVIEW_MESSAGES.cutoffEmpty);
  return pass(input.preview);
}

/**
 * Khoá số liệu mà người dùng đã tick "thực nhận = 0" cho nó. Khi bản chụp đổi (số đơn, số tiền, phí, cấn trừ, thực nhận)
 * khoá đổi theo nên checkbox tự bỏ tick, buộc người dùng xác nhận lại trên số liệu mới.
 */
export function zeroNetFiguresKey(
  statement: WithdrawalStatement | null,
  cutoffStatement: WithdrawalCutoffPreview | null,
): string {
  if (cutoffStatement) {
    return JSON.stringify([
      "cutoff",
      cutoffStatement.cutoffDate,
      cutoffStatement.orders.map((order) => [
        order.pocket, order.grossAmount, order.feeAmount, order.escrowSetoffAmount, order.netPayoutAmount,
      ]),
    ]);
  }
  if (!statement) return "";
  return JSON.stringify([
    "single", statement.pocket, statement.readyAmount, statement.fee, statement.setoff, statement.netReceived,
  ]);
}
