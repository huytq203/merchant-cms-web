import type { IssuingOption, OrderCreationOptions } from "../schemas/order.schema";

/** Phương thức có ít nhất một ngân hàng phát hành được mã thanh toán, giữ thứ tự BE trả. */
export function issuingMethods(options: OrderCreationOptions | undefined): string[] {
  if (!options) return [];
  return [...new Set(options.issuingOptions.map((option) => option.paymentMethod))];
}

/**
 * Ngân hàng hệ thống sẽ phát hành mã cho phương thức, kèm quy tắc hạn của nó. Merchant không chọn ngân hàng nhận tiền
 * (việc đó thuộc cấu hình phía FlexPay/Admin, chốt 21/12/2026); BE tự gán theo đúng quy tắc này
 * (`MerchantOrderIssuingBankPolicy`): ngân hàng mặc định của hệ thống nếu nó phát hành được phương thức, không thì ngân
 * hàng đầu tiên phát hành được. FE chỉ dùng nó để hiện đúng hạn trước khi tạo, không hiện tên ngân hàng.
 */
export function systemIssuingOption(
  options: OrderCreationOptions | undefined,
  paymentMethod: string,
): IssuingOption | undefined {
  const candidates = options?.issuingOptions.filter((option) => option.paymentMethod === paymentMethod) ?? [];
  return candidates.find((option) => option.bankCode === options?.defaultBank) ?? candidates[0];
}
