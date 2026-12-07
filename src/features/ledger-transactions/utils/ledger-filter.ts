import { z } from "zod";
import { formatSubMerchantIds, parseSubMerchantIds } from "@/features/sub-merchants/utils/sub-merchant-ids";
import { LEDGER_DEFAULT_DAYS, LEDGER_KEYWORD_MAX, LEDGER_MAX_DAYS, LEDGER_MAX_SUB_IDS } from "../constants/ledger-transaction.constants";
import {
  ledgerDirectionSchema,
  ledgerPocketSchema,
  ledgerTypeSchema,
  type LedgerFilterValues,
  type LedgerListFilter,
} from "../schemas/ledger-transaction.schema";

type RawSearchParams = Record<string, string | string[] | undefined>;

const DAY_MS = 86_400_000;
const dayParam = z.iso.date();

/** Hôm nay theo giờ Việt Nam (server Next có thể chạy UTC), dạng yyyy-MM-dd. */
export function todayInVietnam(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
}

const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Số ngày tính cả hai đầu giữa hai ngày yyyy-MM-dd. */
export const inclusiveDays = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;

/** 7 ngày gần nhất tính cả hôm nay. */
export function defaultLedgerRange(now = new Date()): Pick<LedgerListFilter, "fromDate" | "toDate"> {
  const today = todayInVietnam(now);
  return { fromDate: addDays(today, -(LEDGER_DEFAULT_DAYS - 1)), toDate: today };
}

function numberParam(value: string | string[] | undefined, fallback: number, max = Infinity): number {
  const parsed = typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : fallback;
}

function amountParam(value: string | string[] | undefined): number | undefined {
  // Chỉ chữ số: Number(" 5") hay Number("1e3") vẫn ra số nhưng không phải thứ người dùng gõ.
  if (typeof value !== "string" || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

/**
 * Đọc bộ lọc từ search params; giá trị lạ bị bỏ để BE khỏi trả 400 (URL sửa tay, link cũ). Khoảng ngày thiếu, sai,
 * đảo ngược hoặc quá 92 ngày thì về 7 ngày gần nhất.
 */
export function parseLedgerSearchParams(raw: RawSearchParams, now = new Date()): LedgerListFilter {
  const from = dayParam.safeParse(raw.fromDate);
  const to = dayParam.safeParse(raw.toDate);
  const range =
    from.success && to.success && validateLedgerFilter({ fromDate: from.data, toDate: to.data }) === undefined
      ? { fromDate: from.data, toDate: to.data }
      : defaultLedgerRange(now);
  const subMerchantIds = parseSubMerchantIds(raw.subMerchantIds).slice(0, LEDGER_MAX_SUB_IDS);
  const type = ledgerTypeSchema.safeParse(raw.type);
  const direction = ledgerDirectionSchema.safeParse(raw.direction);
  const pocket = ledgerPocketSchema.safeParse(raw.pocket);
  const keyword = typeof raw.keyword === "string" ? raw.keyword.trim().slice(0, LEDGER_KEYWORD_MAX) : "";
  const minAmount = amountParam(raw.minAmount);
  const maxAmount = amountParam(raw.maxAmount);
  return {
    page: numberParam(raw.page, 1),
    pageSize: numberParam(raw.pageSize, 20, 100),
    ...range,
    ...(subMerchantIds.length > 0 ? { subMerchantIds } : {}),
    ...(type.success ? { type: type.data } : {}),
    ...(direction.success ? { direction: direction.data } : {}),
    ...(pocket.success ? { pocket: pocket.data } : {}),
    ...(keyword ? { keyword } : {}),
    ...(minAmount !== undefined ? { minAmount } : {}),
    ...(maxAmount !== undefined ? { maxAmount } : {}),
  };
}

/** Search params của trang (giữ `tab=ledger`) và của route proxy. */
export function toLedgerSearchParams(filter: LedgerListFilter): URLSearchParams {
  const params = new URLSearchParams({
    page: String(filter.page),
    pageSize: String(filter.pageSize),
    fromDate: filter.fromDate,
    toDate: filter.toDate,
  });
  const subMerchantIds = formatSubMerchantIds(filter.subMerchantIds);
  if (subMerchantIds) params.set("subMerchantIds", subMerchantIds);
  if (filter.type) params.set("type", filter.type);
  if (filter.direction) params.set("direction", filter.direction);
  if (filter.pocket) params.set("pocket", filter.pocket);
  if (filter.keyword) params.set("keyword", filter.keyword);
  if (filter.minAmount !== undefined) params.set("minAmount", String(filter.minAmount));
  if (filter.maxAmount !== undefined) params.set("maxAmount", String(filter.maxAmount));
  return params;
}

/** Kiểm bộ lọc trước khi gửi (cùng luật BE) để báo ngay dưới form; trả câu lỗi hoặc undefined. */
export function validateLedgerFilter(values: LedgerFilterValues): string | undefined {
  if (!values.fromDate || !values.toDate) return "Vui lòng chọn khoảng thời gian";
  if (values.fromDate > values.toDate) return "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc";
  if (inclusiveDays(values.fromDate, values.toDate) > LEDGER_MAX_DAYS) {
    return `Chỉ xem được tối đa ${LEDGER_MAX_DAYS} ngày một lần, vui lòng thu hẹp khoảng thời gian`;
  }
  if (values.minAmount !== undefined && values.maxAmount !== undefined && values.minAmount > values.maxAmount) {
    return "Số tiền từ không được lớn hơn số tiền đến";
  }
  return undefined;
}
