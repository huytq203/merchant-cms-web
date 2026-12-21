import { EXPIRY_CHOICES } from "../constants/Order.constants";
import type { IssuingOption } from "../schemas/order.schema";

/**
 * Hạn thanh toán của đơn trước khi tạo, đúng như BE sẽ ghi (chốt 21/12/2026: hạn QR hiển thị theo thời gian sống mã QR
 * của ngân hàng).
 * - Ngân hàng giữ hạn cố định (QR Vietcombank): hạn mặc định của ngân hàng; hạn dài hơn merchant chọn cũng bị BE cắt.
 * - Ngân hàng giữ hạn merchant chọn (VPBank): hạn đã chọn, không chọn thì hạn mặc định.
 * Chưa biết phương thức/ngân hàng hoặc thông số (đang tải/lỗi) thì trả null, không đoán.
 */
export function orderExpiresAt(option: IssuingOption | undefined, chosenMinutes: string, now: Date): Date | null {
  if (!option) return null;
  const chosen = Number(chosenMinutes);
  const minutes = option.merchantExpiryAllowed && chosen > 0 ? chosen : option.defaultValidityMinutes;
  return new Date(now.getTime() + minutes * 60_000);
}

/**
 * Hạn gửi lên BE: ngân hàng giữ hạn cố định thì không gửi, để hạn chọn lúc trước (ở ngân hàng khác) không đi theo.
 * Chưa có thông số thì gửi nguyên lựa chọn, BE tự áp quy tắc của ngân hàng.
 */
export function submittedExpiryMinutes(option: IssuingOption | undefined, chosenMinutes: string): string {
  return option && !option.merchantExpiryAllowed ? "0" : chosenMinutes;
}

/** Lựa chọn hạn khi ngân hàng giữ hạn merchant chọn; dòng đầu là hạn mặc định ghi rõ độ dài thật. */
export function expiryOptions(option: IssuingOption | undefined) {
  const minutes = option?.defaultValidityMinutes;
  return [{ value: "0", label: minutes ? `Mặc định (${minutes} phút)` : "Mặc định" }, ...EXPIRY_CHOICES];
}

/**
 * Câu hiện thay cho ô chọn hạn khi ngân hàng giữ hạn cố định; ngân hàng cho chọn hạn thì không có. Không nêu tên ngân
 * hàng: merchant không chọn và không cần biết ngân hàng nhận tiền (chốt 21/12/2026).
 */
export function fixedExpiryText(option: IssuingOption | undefined): string | undefined {
  if (!option || option.merchantExpiryAllowed) return undefined;
  return `${option.defaultValidityMinutes} phút, theo thời hạn của mã QR`;
}
