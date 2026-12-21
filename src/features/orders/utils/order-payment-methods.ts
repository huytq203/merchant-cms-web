import type { EffectivePaymentMethod } from "@/features/payment-methods/schemas";
import { fromEffectivePaymentMethods, paymentMethodLabel } from "@/features/payment-methods/utils/payment-method-availability";

export type PaymentMethodChoice = { value: string; label: string };

const DEFAULT_METHOD = "QR";

/** Câu mô tả nguồn cấu hình theo kế thừa Terminal → Sub → Master → mặc định hệ thống (SRS Quản trị merchant v2, QT-04). */
const SOURCE_DESCRIPTIONS: Record<string, string> = {
  TERMINAL: "Theo cấu hình riêng của Terminal.",
  SUB: "Theo cấu hình riêng của Sub-merchant.",
  MASTER: "Kế thừa cấu hình của Master.",
  SYSTEM_DEFAULT: "Theo cấu hình mặc định của hệ thống.",
};

/**
 * Phương thức hiện trên form tạo đơn (chốt 18/12/2026): chỉ cái đang khả dụng ở cấu hình hiệu lực của phạm vi đã chọn
 * và có ngân hàng phát hành được mã (`issuing`, lấy từ BE, chốt 21/12/2026). Thẻ, ví liên kết... bật trong cấu hình vẫn
 * không phát hành được mã nên không hiện; phương thức đang ngừng không hiện vì chọn nó chắc chắn bị BE từ chối.
 */
export function creatablePaymentMethods(
  config: EffectivePaymentMethod | null | undefined,
  issuing: readonly string[],
): PaymentMethodChoice[] {
  if (!config) return [];
  const available = new Set(
    fromEffectivePaymentMethods(config).filter((item) => item.available).map((item) => item.code),
  );
  return issuing.filter((method) => available.has(method)).map((method) => ({
    value: method,
    label: paymentMethodLabel(method),
  }));
}

/**
 * Giữ lựa chọn hiện tại nếu còn hợp lệ; đã bị xóa (đổi Sub/Terminal) hoặc không còn trong danh sách thì điền lại:
 * QR nếu có, không thì phương thức đầu tiên, không còn gì thì rỗng.
 */
export function pickPaymentMethod(current: string, options: readonly PaymentMethodChoice[]): string {
  if (options.some((option) => option.value === current)) return current;
  if (options.some((option) => option.value === DEFAULT_METHOD)) return DEFAULT_METHOD;
  return options[0]?.value ?? "";
}

/** Lý do không tạo được đơn khi phạm vi không còn phương thức nào dùng được; ưu tiên câu BE trả về. */
export function noCreatableMethodReason(config: EffectivePaymentMethod, issuing: readonly string[]): string {
  const suspended = fromEffectivePaymentMethods(config).find(
    (item) => !item.available && item.reason && issuing.includes(item.code),
  );
  const head = "Chưa tạo được đơn: phạm vi này không có phương thức thanh toán nào khả dụng để tạo đơn.";
  if (suspended?.reason) return `${head} ${suspended.reason}`;
  const names = issuing.map(paymentMethodLabel).join(", ");
  return `${head} Cần bật ${names} trong cấu hình hình thức thanh toán.`;
}

export function sourceDescription(source: string | null | undefined): string | undefined {
  return source ? SOURCE_DESCRIPTIONS[source] : undefined;
}
