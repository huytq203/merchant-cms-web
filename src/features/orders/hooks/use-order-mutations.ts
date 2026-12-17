import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { OrderFormData } from "../schemas/order.schema";
import { orderRequest } from "../order-api";
import type { Order } from "../types/types";
import { isIssuancePending } from "../utils/order-mapper";

function useOrderMutation<TVariables>(
  request: (variables: TVariables) => Promise<Order>,
  successMessage: string | ((order: Order) => string),
  onFailure?: (variables: TVariables) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: async (order) => {
      client.setQueryData(["orders", "detail", order.id], order);
      await client.invalidateQueries({ queryKey: ["orders", "list"] });
      toast.success(typeof successMessage === "function" ? successMessage(order) : successMessage);
    },
    onError: (_error, variables) => onFailure?.(variables),
  });
}

/** Re-submitting while a request is in flight returns that same request, so one click-pair makes one order. */
export function useCreateOrder() {
  const inFlight = useRef<Promise<Order> | null>(null);
  const mutation = useOrderMutation(
    (values: OrderFormData) => orderRequest<Order>("", { method: "POST", body: JSON.stringify(values) }),
    // Đơn đang tạo mã thanh toán (BE MR !184) đã ghi nhận nhưng chưa có QR: không báo như đơn đã sẵn sàng thu tiền.
    (order) => (isIssuancePending(order) ? "Đã ghi nhận đơn hàng, đang tạo mã thanh toán" : "Tạo đơn hàng thành công"),
  );
  const create = (values: OrderFormData): Promise<Order> => {
    if (inFlight.current) return inFlight.current;
    const request = mutation.mutateAsync(values).finally(() => {
      inFlight.current = null;
    });
    inFlight.current = request;
    return request;
  };
  return { create, isPending: mutation.isPending, error: mutation.error, reset: mutation.reset };
}

/** After a bank refusal or outage the customer may have just paid, so the order is read again before a retry. */
export function useCancelOrder() {
  const client = useQueryClient();
  const mutation = useOrderMutation(
    (id: string) => orderRequest<Order>(`/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
    "Đã hủy đơn hàng",
    (id) => {
      void client.invalidateQueries({ queryKey: ["orders", "detail", id] });
      void client.invalidateQueries({ queryKey: ["orders", "list"] });
    },
  );
  return { cancel: mutation.mutateAsync, isPending: mutation.isPending, error: mutation.error, reset: mutation.reset };
}

export function useRefreshOrderQr() {
  const mutation = useOrderMutation(
    (id: string) => orderRequest<Order>(`/${encodeURIComponent(id)}/refresh-qr`, { method: "POST" }),
    // BE vẫn chưa phát hành xong (MR !184): đơn trả về chưa có QR, không báo như đã có mã mới.
    (order) => (isIssuancePending(order) && !order.qrCode ? "Đang tạo mã thanh toán, vui lòng thử lại sau ít phút" : "Đã làm mới mã QR"),
  );
  return {
    refresh: mutation.mutateAsync,
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    error: mutation.error,
    reset: mutation.reset,
  };
}
