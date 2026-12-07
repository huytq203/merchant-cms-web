import { z } from "zod";

/** Nhóm giao dịch sổ phụ (BE `MerchantLedgerTransactionQueryService.TYPES`). */
export const ledgerTypeSchema = z.enum([
  "ORDER", "WITHDRAWAL", "ESCROW", "REFUND", "FREEZE", "DISBURSEMENT", "TOPUP", "DISBURSEMENT_RETURN", "OTHER",
]);
/** CREDIT tiền vào số dư, DEBIT tiền ra, INTERNAL chỉ chuyển giữa các ngăn (tổng không đổi). */
export const ledgerDirectionSchema = z.enum(["CREDIT", "DEBIT", "INTERNAL"]);
/** Nguồn tiền của lô doanh thu: WALLET thu hộ qua ví FlexPay, OTHER thu-chi hộ khác. */
export const ledgerPocketSchema = z.enum(["WALLET", "OTHER"]);

/**
 * Một dòng tab "Giao dịch merchant" (04/12/2026): một lệnh sổ phụ của Wallet Core trên một Sub (hoặc ký quỹ của Master),
 * mọi ngăn số dư. BE `MerchantLedgerTransactionResponse`; trường lạ được bỏ qua.
 */
export const ledgerTransactionSchema = z.object({
  operationId: z.string(),
  occurredAt: z.string(),
  // Nhóm mới BE thêm sau này vẫn hiện được dưới nhãn gốc thay vì làm hỏng cả trang.
  type: z.string(),
  commandType: z.string().nullish(),
  label: z.string().nullish(),
  direction: ledgerDirectionSchema,
  amount: z.number(),
  netAmount: z.number(),
  buckets: z.record(z.string(), z.number()).nullish(),
  pockets: z.array(z.string()).nullish(),
  ownerType: z.string(),
  merchantId: z.string(),
  merchantCode: z.string().nullish(),
  merchantName: z.string().nullish(),
  subMerchantId: z.string().nullish(),
  subMerchantCode: z.string().nullish(),
  subMerchantName: z.string().nullish(),
  referenceCode: z.string().nullish(),
  orderCode: z.string().nullish(),
  transactionCode: z.string().nullish(),
  requestId: z.string().nullish(),
});

export type LedgerTransaction = z.infer<typeof ledgerTransactionSchema>;
export type LedgerType = z.infer<typeof ledgerTypeSchema>;
export type LedgerDirection = z.infer<typeof ledgerDirectionSchema>;
export type LedgerPocket = z.infer<typeof ledgerPocketSchema>;

export interface LedgerListFilter {
  page: number;
  pageSize: number;
  /** Ngày giờ Việt Nam `yyyy-MM-dd`, bao gồm; luôn có (mặc định 7 ngày gần nhất). */
  fromDate: string;
  toDate: string;
  subMerchantIds?: string[];
  type?: LedgerType;
  direction?: LedgerDirection;
  pocket?: LedgerPocket;
  keyword?: string;
  minAmount?: number;
  maxAmount?: number;
}

export type LedgerFilterValues = Omit<LedgerListFilter, "page" | "pageSize">;

export interface LedgerListResult {
  rows: LedgerTransaction[];
  total: number;
}
