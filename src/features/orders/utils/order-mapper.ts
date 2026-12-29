import { ORDER_STATUS_DISPLAY_OPTIONS, labelOf } from "../constants/Order.constants";
import type { Order, OrderFormData } from "../schemas/order.schema";

const BUSINESS_TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Đơn dịch vụ tiện ích do FlexPay tự mở và tự chốt theo kết quả giao hàng: merchant chỉ xem, BE từ chối mọi thao tác. */
export function isUtilityOrder(order: Pick<Order, "origin">): boolean {
  return order.origin === "UTILITY";
}

/** Đơn tiện ích đang chờ là chờ đối tác giao hàng, khách đã xác nhận mua; ghi "Chờ thanh toán" là sai. Cùng câu với Admin. */
export const UTILITY_WAITING_LABEL = "Chờ giao hàng";
/** Nhãn trạng thái của một đơn cụ thể; danh sách, chi tiết và Tổng quan dùng chung để một đơn không mang hai nhãn. */
export function orderStatusLabel(order: Pick<Order, "status" | "origin">): string {
  if (order.status === "ACTIVE" && isUtilityOrder(order)) return UTILITY_WAITING_LABEL;
  return labelOf(ORDER_STATUS_DISPLAY_OPTIONS, order.status);
}
/** Câu trả lời khi có ai gọi thẳng thao tác hủy hoặc mở QR của đơn tiện ích. */
export const UTILITY_ORDER_MANAGED_TEXT = "Đơn dịch vụ tiện ích do hệ thống tự xử lý, không thao tác được";

/** BE only re-issues a QR for an order that is still ACTIVE (unpaid); a utility order never has one. */
export function canRefreshQr(order: Pick<Order, "status" | "origin">): boolean {
  return order.status === "ACTIVE" && !isUtilityOrder(order);
}

/** Nhãn phụ của đơn ACTIVE chưa có mã thanh toán; giữ nguyên nhóm trạng thái "Chờ thanh toán" và bộ lọc. */
export const ISSUANCE_PENDING_LABEL = "Đang tạo mã thanh toán";
/** Câu thay cho QR ở mọi chỗ vẽ mã (hộp QR, chi tiết, sau khi tạo đơn). */
export const ISSUANCE_PENDING_QR_TEXT = "Đang tạo mã thanh toán, vui lòng bấm Làm mới QR sau ít phút.";

/**
 * Đơn chờ thanh toán nhưng ngân hàng chưa phát hành xong QR/VA (BE MR !184): chưa có mã để khách quét, merchant
 * bấm Làm mới QR sau ít phút. Vắng `issuanceStatus` (BE cũ) nghĩa là đã phát hành. Đơn tiện ích không bao giờ có mã.
 */
export function isIssuancePending(order: Pick<Order, "status" | "issuanceStatus" | "origin">): boolean {
  return order.status === "ACTIVE" && order.issuanceStatus === "PENDING" && !isUtilityOrder(order);
}

/** Only an unpaid order (ACTIVE) can be cancelled; every other status and utility orders are refused by the BE with 409. */
export function canCancelOrder(order: Pick<Order, "status" | "origin">): boolean {
  return order.status === "ACTIVE" && !isUtilityOrder(order);
}

/** Chỉ đơn đã thanh toán mới hoàn được; đơn tiện ích đã giao hàng cho khách nên không hoàn qua Merchant. */
export function canRefundOrder(order: Pick<Order, "status" | "origin">): boolean {
  return order.status === "SUCCESS" && !isUtilityOrder(order);
}

/** Khách hàng chịu phí thu hộ (khách trả thêm ngoài giá trị đơn); vắng/MERCHANT là merchant chịu. */
export function isSenderFeeBearer(order: Pick<Order, "feeBearer">): boolean {
  return order.feeBearer === "SENDER";
}

/** Tổng tiền khách phải thanh toán (ghi trên mã QR): ưu tiên `payableAmount` từ BE, fallback theo `feeBearer`. */
export function customerPayableAmount(
  order: Pick<Order, "amount" | "feeAmount" | "feeBearer" | "payableAmount">,
): number {
  if (order.payableAmount != null) return order.payableAmount;
  if (isSenderFeeBearer(order) && order.feeAmount != null && order.feeAmount > 0) {
    return order.amount + order.feeAmount;
  }
  return order.amount;
}

/** Phí giao dịch khách phải trả (đã gồm VAT): bằng 0 khi merchant chịu phí, dương chỉ khi `feeBearer = SENDER`. */
export function customerFeeAmount(
  order: Pick<Order, "amount" | "feeAmount" | "feeBearer" | "payableAmount">,
): number {
  if (!isSenderFeeBearer(order)) return 0;
  if (order.feeAmount != null) return Math.max(0, order.feeAmount);
  if (order.payableAmount != null) return Math.max(0, order.payableAmount - order.amount);
  return 0;
}

/** Chu kỳ tự hỏi trạng thái thanh toán khi đang mở mã QR/chi tiết đơn chờ trả (khớp customer-display: 3 giây). */
export const ORDER_PAYMENT_POLL_MS = 3_000;

/** Trạng thái đã nhận tiền nhưng hệ thống đang ghi có vào số dư, chưa chốt SUCCESS. */
const SETTLING_ORDER_STATUSES = new Set<Order["status"]>([
  "PAYMENT_CONFIRMED",
  "CREDIT_PENDING",
  "CREDIT_POSTING",
  "CREDIT_RECONCILIATION_REQUIRED",
]);

/** Trạng thái coi như khách đã thanh toán thành công (khớp PAID_STATUSES của customer-display và BE). */
const PAID_ORDER_STATUSES = new Set<Order["status"]>([...SETTLING_ORDER_STATUSES, "SUCCESS"]);

/** Đơn đã nhận tiền nhưng đang chờ ghi có xong (hiển thị "Đang xử lý" / "Chờ ghi có" trên bảng). */
export function isOrderSettling(status: Order["status"]): boolean {
  return SETTLING_ORDER_STATUSES.has(status);
}

/** Đơn đã nhận tiền từ khách (đang ghi có hoặc đã hoàn tất). */
export function isOrderPaid(status: Order["status"]): boolean {
  return PAID_ORDER_STATUSES.has(status);
}

/** Chỉ tự poll khi đơn thu hộ thường đang chờ thanh toán (ACTIVE) và chưa quá hạn mã QR. */
export function shouldPollOrderPayment(
  order: Pick<Order, "status" | "expiredAt" | "origin"> | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!order) return false;
  return order.status === "ACTIVE" && !isUtilityOrder(order) && !isOrderQrExpired(order, now);
}

/** `expiredAt` arrives zone-less in business time (UTC+7); null when absent or unreadable. */
export function parseExpiredAt(expiredAt: string | null | undefined): Date | null {
  if (!expiredAt) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(expiredAt);
  const parsed = new Date(hasZone ? expiredAt : `${expiredAt}+07:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** The order is unpaid but its payment window has already closed, so the old QR must not be shown. */
export function isOrderQrExpired(order: Pick<Order, "status" | "expiredAt">, now: Date): boolean {
  if (order.status !== "ACTIVE") return false;
  const expiresAt = parseExpiredAt(order.expiredAt);
  return expiresAt !== null && expiresAt.getTime() <= now.getTime();
}

/** `HH:MM:SS` until the QR closes; hours keep counting past 24 so a long window stays readable. */
export function formatCountdown(expiredAt: string | null | undefined, now: Date): string | null {
  const expiresAt = parseExpiredAt(expiredAt);
  if (!expiresAt) return null;
  const seconds = Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

/** BE reads `expiredAt` as a zone-less LocalDateTime in business time (UTC+7). */
export function toExpiredAt(minutes: number | undefined, now: Date): string | undefined {
  if (!minutes || minutes <= 0) return undefined;
  const target = new Date(now.getTime() + minutes * 60_000);
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(target);
  return parts.replace(" ", "T");
}

export function toOrderCreateRequest(values: OrderFormData, merchantId: string, now: Date = new Date()) {
  const expiredAt = toExpiredAt(values.expiryMinutes, now);
  return {
    merchantId,
    orderCode: values.orderCode,
    productName: values.productName,
    amount: values.amount,
    currency: values.currency,
    paymentMethod: values.paymentMethod,
    ...(values.orderDescription ? { orderDescription: values.orderDescription } : {}),
    ...(expiredAt ? { expiredAt } : {}),
    ...(values.subMerchantId ? { subMerchantId: values.subMerchantId } : {}),
    ...(values.terminalId ? { terminalId: values.terminalId } : {}),
    ...(values.voucherCode ? { voucherCode: values.voucherCode } : {}),
    ...(values.buyerPhone ? { buyerPhone: values.buyerPhone } : {}),
  };
}
