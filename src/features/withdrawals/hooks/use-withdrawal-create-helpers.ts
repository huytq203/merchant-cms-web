import { vnToday } from "@/lib/utils/vn-time";
import {
  withdrawalFormSchema,
  type WithdrawalBalance,
  type WithdrawalCutoffPreview,
  type WithdrawalMode,
  type WithdrawalPocket,
  type WithdrawalPreview,
} from "../schemas/withdrawal.schema";
import type { WithdrawalFailureKind } from "../utils/withdrawal-errors";
import { cutoffOrderAmounts } from "../utils/withdrawal-mapper";

/** Một Sub mà người dùng được chọn để rút (đã lọc theo phạm vi gán của phiên). */
export type WithdrawalSubChoice = { id: string; label: string };

/**
 * SRS v2 (18/11/2026): mỗi Sub đúng 1 TK nên form chỉ chọn Sub; TK nhận là TK đang gán cho Sub, chỉ hiển thị.
 * C1: bổ sung chọn hình thức rút (`BY_AMOUNT` | `BY_CUTOFF_DATE`), số tiền tùy chọn theo nguồn và ngày chốt.
 */
export type WithdrawalFormFields = {
  subMerchantId: string;
  reason: string;
};

export type WithdrawalFormErrors = Partial<Record<keyof WithdrawalFormFields, string>>;
export type WithdrawalCreateStep = "form" | "confirm" | "otp" | "sent";

/** Bản chụp số liệu 1 lệnh rút đã duyệt ở bước 2; mã OTP và lệnh tạo gắn đúng bộ số liệu này. */
export type WithdrawalStatement = Pick<WithdrawalBalance, "readyAmount" | "setoff" | "zeroNet" | "escrowShortfallAfter"> & {
  fee: number;
  netReceived: number;
  /** Nguồn tiền của lệnh (GĐ6); null khi BE chưa tách ngăn. */
  pocket: WithdrawalPocket | null;
  /** Hình thức rút gửi lên BE (`BY_AMOUNT` khi đã tách ngăn; undefined cho BE cũ không tách ngăn). */
  withdrawalMode?: WithdrawalMode;
};

/**
 * Ngày hôm nay dạng `yyyy-MM-dd` theo giờ Việt Nam, dùng làm ngày chốt mặc định của chế độ "Rút đến ngày".
 * Không dùng múi giờ trình duyệt: máy đặt múi khác (hoặc UTC) trong khoảng 00:00–07:00 giờ VN sẽ ra ngày hôm trước,
 * trong khi BE chốt kỳ theo `Asia/Ho_Chi_Minh`.
 */
export function todayIsoDate(now: Date = new Date()): string {
  return vnToday(now);
}

/** Validate và dựng payload tạo 1 lệnh rút cho `POST /withdrawals`. */
export function parseSingleWithdrawalFields(
  values: WithdrawalFormFields,
  bankAccountId: string | undefined,
  statement: Pick<WithdrawalStatement, "readyAmount" | "pocket" | "withdrawalMode">,
) {
  return withdrawalFormSchema.safeParse({
    subMerchantId: values.subMerchantId,
    ...(bankAccountId ? { bankAccountId } : {}),
    ...(statement.pocket ? { pocket: statement.pocket } : {}),
    ...(statement.withdrawalMode ? { withdrawalMode: statement.withdrawalMode } : {}),
    amount: statement.readyAmount,
    ...(values.reason.trim() ? { reason: values.reason } : {}),
  });
}

/** Dựng bản chụp xem lại từ kết quả xem trước `GET /preview` (chế độ `BY_AMOUNT` nhập số tiền tùy chỉnh). */
export function statementFromPreview(preview: WithdrawalPreview, pocket: WithdrawalPocket | null): WithdrawalStatement {
  return {
    readyAmount: preview.grossAmount,
    fee: preview.feeAmount,
    setoff: preview.escrowSetoffAmount,
    netReceived: preview.netPayoutAmount,
    zeroNet: preview.requiresZeroPayoutConfirmation,
    escrowShortfallAfter: preview.shortfallAfter,
    pocket: preview.pocket ?? pocket,
    withdrawalMode: "BY_AMOUNT",
  };
}

/** Dựng bản chụp xem lại từ `GET /balance` (mặc định rút toàn bộ khả dụng của nguồn hoặc BE cũ). */
export function statementFromBalance(
  balance: WithdrawalBalance,
  pocket: WithdrawalPocket | null,
  hasPockets: boolean,
): WithdrawalStatement | null {
  if (balance.fee === null || balance.netReceived === null) return null;
  return {
    readyAmount: balance.readyAmount,
    setoff: balance.setoff,
    fee: balance.fee,
    netReceived: balance.netReceived,
    zeroNet: balance.zeroNet,
    escrowShortfallAfter: balance.escrowShortfallAfter,
    pocket: hasPockets ? pocket : null,
    ...(hasPockets ? { withdrawalMode: "BY_AMOUNT" as const } : {}),
  };
}

/** Dựng body phát OTP cho "Rút đến ngày" từ bản chụp xem trước 1–2 lệnh tách nguồn. */
export function buildCutoffOtpBody(
  subMerchantId: string,
  bankAccountId: string | undefined,
  cutoffStatement: WithdrawalCutoffPreview,
) {
  return {
    subMerchantId,
    ...(bankAccountId ? { bankAccountId } : {}),
    cutoffDate: cutoffStatement.cutoffDate,
    ...cutoffOrderAmounts(cutoffStatement.orders),
  };
}

/** Các mã lỗi cần quay về bước 1 và đọc lại số dư / xem trước (C1, C3, GĐ6, SRS v2). */
const RETURN_TO_FORM_KINDS: ReadonlySet<WithdrawalFailureKind> = new Set([
  "statementChanged",
  "nothingReady",
  "automaticMode",
  "overdraftOutstanding",
  "pocketRequired",
  "pocketBalanceUnavailable",
  "amountExceedsAvailable",
  "modeInvalid",
  "cutoffNothingEligible",
  "cutoffAmountRequired",
  "masterLocked",
  "subLocked",
  "subTerminated",
  "masterTerminated",
]);

export function shouldReturnToFormOnFailure(kind: WithdrawalFailureKind): boolean {
  return RETURN_TO_FORM_KINDS.has(kind);
}
