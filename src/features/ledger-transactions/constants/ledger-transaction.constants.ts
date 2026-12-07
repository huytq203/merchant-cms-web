import type { LedgerDirection, LedgerPocket, LedgerType } from "../schemas/ledger-transaction.schema";

export const LEDGER_DEFAULT_DAYS = 7;
/** Trần khoảng ngày của BE (một quý). */
export const LEDGER_MAX_DAYS = 92;
/** Trần Sub một lần lọc của BE (`@Size(max = 200)`). */
export const LEDGER_MAX_SUB_IDS = 200;
export const LEDGER_KEYWORD_MAX = 100;

export const LEDGER_TYPE_LABELS: Record<LedgerType, string> = {
  ORDER: "Thanh toán đơn hàng",
  WITHDRAWAL: "Rút tiền",
  ESCROW: "Ký quỹ",
  REFUND: "Hoàn tiền",
  FREEZE: "Đóng băng",
  DISBURSEMENT: "Chi hộ",
  TOPUP: "Nạp tiền",
  DISBURSEMENT_RETURN: "Hoàn trả lệnh chi",
  OTHER: "Khác",
};

export const LEDGER_DIRECTION_LABELS: Record<LedgerDirection, string> = {
  CREDIT: "Tiền vào",
  DEBIT: "Tiền ra",
  INTERNAL: "Chuyển ngăn",
};

export const LEDGER_POCKET_LABELS: Record<LedgerPocket, string> = {
  WALLET: "Thu hộ ví FlexPay",
  OTHER: "Thu-chi hộ khác",
};

/** Tên ngăn số dư của sổ phụ Wallet Core. */
export const LEDGER_BUCKET_LABELS: Record<string, string> = {
  PENDING_TN: "Chờ quyết toán",
  RULE_HELD: "Tạm giữ",
  ORDER_FROZEN: "Đóng băng",
  AVAILABLE: "Khả dụng",
  WITHDRAWAL_RESERVED: "Giữ cho lệnh rút",
  ESCROW_FUNDING_RESERVED: "Giữ để góp ký quỹ",
  DISBURSEMENT_RESERVED: "Giữ cho chi hộ",
  ESCROW_AVAILABLE: "Ký quỹ khả dụng",
  ESCROW_RETURN_RESERVED: "Giữ để hoàn ký quỹ",
  INCOMING_SUSPENSE: "Tiền về chờ phân bổ",
};

export const toOptions = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));
