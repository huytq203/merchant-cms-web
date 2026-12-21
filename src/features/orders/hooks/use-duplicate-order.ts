import { useQuery } from "@tanstack/react-query";
import { orderQueries } from "../order-queries";
import type { Order } from "../types/types";

/**
 * Đơn chưa thanh toán đã dùng mã này. BE trả lại chính đơn đó (mã thanh toán và hạn cũ) khi gửi lại đúng thông tin,
 * và từ chối khi khác thông tin, nên form báo trước để merchant không tưởng là tạo đơn mới.
 */
export function useDuplicateOrder(orderCode: string): { order: Order | undefined; checkFailed: boolean } {
  const code = orderCode.trim();
  const query = useQuery({
    ...orderQueries.list({ page: 1, pageSize: 10, orderCode: code }),
    enabled: code.length > 0,
    select: (data) => data.rows.find((row) => row.status === "ACTIVE" && row.orderCode.toLowerCase() === code.toLowerCase()),
  });
  // Không kiểm được thì nói rõ, không im lặng coi như mã mới (hạn hiển thị có thể khác nếu mã đã có).
  return { order: query.data, checkFailed: query.isError };
}
