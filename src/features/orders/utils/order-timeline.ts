import type { StepState } from "@/components/page/StepProgress";
import type { IssuanceStatus, OrderStatus } from "../schemas/order.schema";

export const ORDER_STEPS = ["Tạo đơn", "Chờ thanh toán", "Đã thanh toán", "Ghi có", "Thành công"] as const;

/** Index of the step an order is on; equal to the step count once it has fully succeeded. */
const POSITION: Record<OrderStatus, { current: number; failed?: boolean }> = {
  PENDING: { current: 0 },
  ACTIVE: { current: 1 },
  PAYMENT_CONFIRMED: { current: 2 },
  CREDIT_PENDING: { current: 3 },
  CREDIT_POSTING: { current: 3 },
  // alias chuyển tiếp, gỡ sau 1 sprint: như CREDIT_POSTING, không phải bước thất bại.
  CREDIT_RECONCILIATION_REQUIRED: { current: 3 },
  SUCCESS: { current: ORDER_STEPS.length },
  FAILED: { current: 1, failed: true },
  EXPIRED: { current: 1 },
  CANCELLED: { current: 1, failed: true },
};

export function orderStepStates(status: OrderStatus): StepState[] {
  const { current, failed } = POSITION[status];
  return ORDER_STEPS.map((_, index) => {
    if (index < current) return "done";
    if (index > current) return "upcoming";
    return failed ? "failed" : "current";
  });
}

export type OrderNote = { tone: "info" | "warning" | "danger" | "success"; text: string };

const UTILITY_PROCESSING_NOTE: OrderNote = {
  tone: "info",
  text: "Giao dịch dịch vụ tiện ích đang xử lý. Đơn tự cập nhật khi đối tác báo kết quả, bạn không cần thao tác.",
};

/** Đơn tiện ích không có mã QR và merchant không tạo lại được, nên không dùng các câu hướng dẫn của đơn thu hộ. */
export function utilityOrderNote(status: OrderStatus): OrderNote {
  switch (status) {
    case "PENDING":
    case "ACTIVE":
      return UTILITY_PROCESSING_NOTE;
    case "FAILED":
    case "EXPIRED":
    case "CANCELLED":
      return { tone: "info", text: "Giao dịch dịch vụ tiện ích không thành công nên không ghi nhận doanh thu." };
    default:
      return orderNote(status, false);
  }
}

/**
 * What an order's status means for the merchant, and what (if anything) they can do.
 * `issuanceStatus` (BE MR !184) chỉ đổi câu ở hai trường hợp: ACTIVE chưa có mã (PENDING) và FAILED do ngân hàng từ
 * chối phát hành (FAILED) — khi đó BE cho gửi lại yêu cầu tạo đơn cùng mã, cùng nội dung để mở lại đơn.
 */
export function orderNote(status: OrderStatus, qrExpired: boolean, issuanceStatus?: IssuanceStatus | null): OrderNote {
  if (status === "ACTIVE" && issuanceStatus === "PENDING" && !qrExpired) {
    return { tone: "info", text: "Đang tạo mã thanh toán nên đơn chưa có mã QR để khách quét. Bấm Làm mới QR sau ít phút." };
  }
  if (status === "FAILED" && issuanceStatus === "FAILED") {
    return {
      tone: "danger",
      text: "Ngân hàng chưa phát hành được mã thanh toán. Bạn có thể gửi lại yêu cầu tạo đơn với cùng mã đơn hàng và cùng nội dung để mở lại đơn.",
    };
  }
  switch (status) {
    case "PENDING":
      return { tone: "info", text: "Đơn vừa được tạo, hệ thống đang cấp mã QR." };
    case "ACTIVE":
      return qrExpired
        ? { tone: "warning", text: "Mã QR đã hết hạn. Làm mới mã QR để khách thanh toán tiếp." }
        : { tone: "info", text: "Đơn đang chờ khách quét mã QR để thanh toán." };
    case "PAYMENT_CONFIRMED":
    case "CREDIT_PENDING":
    case "CREDIT_POSTING":
    case "CREDIT_RECONCILIATION_REQUIRED": // alias chuyển tiếp, gỡ sau 1 sprint
      return { tone: "info", text: "Khách đã thanh toán. Hệ thống đang ghi có tiền vào ví của bạn." };
    case "SUCCESS":
      return { tone: "success", text: "Khách đã thanh toán và tiền đã ghi có vào ví của bạn." };
    case "FAILED":
      return { tone: "danger", text: "Thanh toán không thành công. Bạn có thể tạo đơn mới cho khách." };
    case "EXPIRED":
      return { tone: "warning", text: "Đơn đã hết hạn thanh toán. Hãy tạo đơn mới cho khách." };
    case "CANCELLED":
      return { tone: "info", text: "Đơn đã được hủy." };
  }
}
