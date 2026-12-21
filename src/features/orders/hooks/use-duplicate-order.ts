import { useQuery } from "@tanstack/react-query";
import { orderQueries } from "../order-queries";
import type { Order } from "../types/types";

/**
 * Đơn chưa thanh toán đã dùng mã này. BE trả lại chính đơn đó (mã thanh toán và hạn cũ) khi gửi lại đúng thông tin,
 * và từ chối khi khác thông tin, nên form báo trước để merchant không tưởng là tạo đơn mới.
 */
export function useDuplicateOrder(orderCode: string): Order | undefined {
  const code = orderCode.trim();
  const query = useQuery({
    ...orderQueries.list({ page: 1, pageSize: 10, orderCode: code }),
    enabled: code.length > 0,
    select: (data) => data.rows.find((row) => row.status === "ACTIVE" && row.orderCode.toLowerCase() === code.toLowerCase()),
  });
  return query.data;
}
