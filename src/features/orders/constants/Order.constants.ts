import type { BadgeProps } from "@/components/ui/badge/Badge";
import type { OrderStatus } from "../schemas/order.schema";

type StatusOption = { value: OrderStatus; label: string; variant: BadgeProps["variant"] };

export const ORDER_STATUS_OPTIONS: StatusOption[] = [
  { value: "PENDING", label: "Mới tạo", variant: "secondary" },
  { value: "ACTIVE", label: "Chờ thanh toán", variant: "soft-warning" },
  { value: "PAYMENT_CONFIRMED", label: "Đã xác nhận thanh toán", variant: "soft-primary" },
  { value: "CREDIT_PENDING", label: "Chờ ghi có", variant: "soft-primary" },
  { value: "CREDIT_POSTING", label: "Đang xử lý", variant: "soft-primary" },
  { value: "SUCCESS", label: "Thành công", variant: "soft-success" },
  { value: "FAILED", label: "Thất bại", variant: "soft-danger" },
  { value: "EXPIRED", label: "Hết hạn", variant: "secondary" },
  { value: "CANCELLED", label: "Đã hủy", variant: "soft-danger" },
];

/**
 * alias chuyển tiếp, gỡ sau 1 sprint: BE đã bỏ CREDIT_RECONCILIATION_REQUIRED (thành CREDIT_POSTING) nhưng bản BE
 * cũ còn trả. Chỉ dùng để hiển thị, không đưa vào bộ lọc.
 */
const ORDER_STATUS_ALIAS_OPTIONS: StatusOption[] = [
  { value: "CREDIT_RECONCILIATION_REQUIRED", label: "Đang xử lý", variant: "soft-primary" },
];

/** Mọi trạng thái có thể hiển thị: lựa chọn của bộ lọc cộng với alias chuyển tiếp. */
export const ORDER_STATUS_DISPLAY_OPTIONS: StatusOption[] = [...ORDER_STATUS_OPTIONS, ...ORDER_STATUS_ALIAS_OPTIONS];

export const PAYMENT_METHOD_OPTIONS = [
  { value: "QR", label: "QR Code" },
  { value: "DOMESTIC_CARD", label: "Thẻ nội địa" },
  { value: "INTERNATIONAL_CARD", label: "Thẻ quốc tế" },
  // Nhãn theo SRS §2.6.16 bản 17/12/2026.
  { value: "LINKED_WALLET", label: "Ví điện tử" },
  { value: "VIRTUAL_ACCOUNT", label: "Tài khoản định danh" },
];

/** Phương thức chỉ có ở đơn dịch vụ tiện ích và đơn trả từ ví; chỉ để hiển thị (nhãn trùng Admin), không đưa vào form. */
export const PAYMENT_METHOD_DISPLAY_OPTIONS = [
  ...PAYMENT_METHOD_OPTIONS,
  { value: "FLEXPAY_WALLET", label: "Ví FlexPay" },
  { value: "LINKED_BANK", label: "Thẻ/tài khoản liên kết" },
];

/**
 * Hạn merchant chọn được cho Tài khoản định danh. Không có "Không hết hạn": đơn không chọn hạn vẫn hết hạn theo mặc định
 * của BE (xem `expiryOptions`). QR không dùng danh sách này: hạn QR theo ngân hàng (chốt 21/12/2026).
 */
export const EXPIRY_CHOICES = [
  { value: "60", label: "1 giờ" },
  { value: "720", label: "12 giờ" },
  { value: "1440", label: "24 giờ" },
];

export function labelOf(options: { value: string; label: string }[], value: string | null | undefined): string {
  return options.find((option) => option.value === value)?.label ?? "—";
}
