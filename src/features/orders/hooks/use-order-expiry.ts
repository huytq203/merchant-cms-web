import type { IssuingOption } from "../schemas/order.schema";
import { expiryOptions, fixedExpiryText, orderExpiresAt } from "../utils/order-expiry";

/** Hạn thanh toán hiển thị trên form tạo đơn, theo quy tắc hạn của cặp phương thức + ngân hàng đang chọn. */
export function useOrderExpiry(option: IssuingOption | undefined, chosenMinutes: string, now: Date) {
  return {
    expiresAt: orderExpiresAt(option, chosenMinutes, now),
    /** Có câu này thì hiện câu thay cho ô chọn hạn (ngân hàng giữ hạn cố định). */
    fixedText: fixedExpiryText(option),
    options: expiryOptions(option),
  };
}
