import { domainErrorMessage, isGenericBeMessage, toDomainHttpStatus, type BeError } from "@/lib/be/errors";
import { ORDER_CANCEL_CODES } from "@/features/orders/constants/order-cancel";

export interface CancelFailure {
  status: number;
  body: { message: string; code?: string };
}

const BANK_REJECTED_MESSAGE =
  "Ngân hàng chưa xác nhận hủy mã QR. Đơn hàng có thể đã được thanh toán, vui lòng kiểm tra lại sau ít phút.";
const BANK_UNAVAILABLE_MESSAGE =
  "Chưa kết nối được ngân hàng để hủy mã QR nên đơn hàng chưa được hủy và có thể đã được thanh toán. Vui lòng kiểm tra lại sau ít phút.";

const UNCERTAIN_CODES = new Set(["NETWORK", "TIMEOUT", "INVALID_RESPONSE"]);
const NOT_CANCELLABLE_MESSAGE = "Chỉ hủy được đơn đang chờ thanh toán";
/** Trần độ dài câu BE chuyển thẳng cho trình duyệt, để một body lạ không đẩy đoạn dài lên giao diện. */
const MAX_FORWARDED_MESSAGE = 300;

/**
 * Turns a BE failure of the cancel call into a Vietnamese message plus a stable code. The BE sends a generic 503
 * text and a technical class name in its 404, and every VCB reply other than "00" may mean the order was paid,
 * so those texts are chosen here instead of forwarded.
 * Riêng 4323 `MERCHANT_ORDER_NOT_CANCELLABLE` chuyển nguyên câu BE (cắt tối đa 300 ký tự) vì từ MR !184 câu này phân
 * biệt "không còn chờ thanh toán" với "đang tạo mã thanh toán, thử lại sau ít phút"; BE không gửi câu riêng thì
 * dùng câu cố định.
 */
export function toCancelFailure(error: BeError): CancelFailure {
  if (error.code === "MERCHANT_ORDER_BANK_CANCEL_REJECTED") {
    return { status: 409, body: { message: BANK_REJECTED_MESSAGE, code: ORDER_CANCEL_CODES.bankRejected } };
  }
  if (error.code === "MERCHANT_ORDER_NOT_CANCELLABLE") {
    // `toBeError` luôn điền câu (câu chung theo status khi BE không gửi), nên phải loại câu chung đó ra.
    const beMessage = domainErrorMessage(error).trim();
    const forward = beMessage !== "" && !isGenericBeMessage(beMessage);
    const message = forward ? beMessage.slice(0, MAX_FORWARDED_MESSAGE) : NOT_CANCELLABLE_MESSAGE;
    return { status: 409, body: { message, code: ORDER_CANCEL_CODES.notCancellable } };
  }
  if (error.status >= 500 || UNCERTAIN_CODES.has(error.code)) {
    return { status: 503, body: { message: BANK_UNAVAILABLE_MESSAGE, code: ORDER_CANCEL_CODES.bankUnavailable } };
  }
  if (error.status === 404) return { status: 404, body: { message: "Không tìm thấy đơn hàng" } };
  return { status: toDomainHttpStatus(error), body: { message: domainErrorMessage(error) } };
}
