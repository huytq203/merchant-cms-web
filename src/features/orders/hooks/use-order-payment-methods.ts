import { useQuery } from "@tanstack/react-query";
import { paymentMethodQueries } from "@/features/payment-methods/payment-method-queries";
import { orderQueries } from "../order-queries";
import type { OrderCreationOptions } from "../schemas/order.schema";
import { issuingMethods } from "../utils/order-issuing";
import {
  creatablePaymentMethods,
  noCreatableMethodReason,
  sourceDescription,
  type PaymentMethodChoice,
} from "../utils/order-payment-methods";

export type OrderPaymentMethods = {
  options: PaymentMethodChoice[];
  /** Cấu hình đang lấy từ cấp nào (Terminal / Sub / Master / hệ thống). */
  description?: string;
  isLoading: boolean;
  /** Câu lỗi khi không tải được cấu hình. */
  loadError?: string;
  /** Có cấu hình nhưng không còn phương thức nào tạo được đơn. */
  blockedReason?: string;
  /** Ngân hàng phát hành theo phương thức + ngân hàng mặc định của hệ thống (chốt 21/12/2026). */
  issuing?: OrderCreationOptions;
};

// Không có nút thử lại trên form: đóng rồi mở lại form sẽ tải lại (truy vấn lỗi không có dữ liệu nên được tải lại khi mở).
const LOAD_ERROR = "Không tải được phương thức thanh toán của Sub-merchant. Vui lòng đóng form và mở lại.";
const ISSUING_LOAD_ERROR = "Không tải được danh sách phương thức tạo được đơn. Vui lòng đóng form và mở lại.";

/**
 * Phương thức thanh toán dùng được cho đơn, theo cấu hình hiệu lực Terminal → Sub → Master (SRS QT-04; chốt 18/12/2026). Chưa chọn
 * Sub thì không hỏi BE: form đang khóa, cấu hình cấp Master không phải cấu hình của đơn.
 */
export function useOrderPaymentMethods(subMerchantId: string, terminalId: string): OrderPaymentMethods {
  const query = useQuery({
    ...paymentMethodQueries.effective({ subMerchantId: subMerchantId || undefined, terminalId: terminalId || undefined }),
    enabled: Boolean(subMerchantId),
    // Thử lại một lần: lỗi mạng thoáng qua không nên khóa form (nút tạo đơn bị khóa khi chưa có phương thức).
    retry: 1,
  });
  // Phương thức nào có ngân hàng phát hành được: không phụ thuộc Sub, dùng chung cache với ô ngân hàng.
  const issuing = useQuery({ ...orderQueries.creationOptions(), retry: 1 });
  if (!subMerchantId) return { options: [], isLoading: false };
  // Lỗi trước "đang tải": một truy vấn đã lỗi thì báo ngay, không chờ truy vấn còn lại xong.
  if (query.isError) return { options: [], isLoading: false, loadError: LOAD_ERROR };
  if (issuing.isError) return { options: [], isLoading: false, loadError: ISSUING_LOAD_ERROR };
  if (query.isPending || issuing.isPending) return { options: [], isLoading: true };
  const methods = issuingMethods(issuing.data);
  const options = creatablePaymentMethods(query.data, methods);
  return {
    options,
    description: sourceDescription(query.data.source),
    isLoading: false,
    blockedReason: options.length === 0 ? noCreatableMethodReason(query.data, methods) : undefined,
    issuing: issuing.data,
  };
}
