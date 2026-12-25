import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { orderQueries } from "../order-queries";
import type { Order } from "../types/types";
import { ORDER_PAYMENT_POLL_MS, isOrderPaid, shouldPollOrderPayment } from "../utils/order-mapper";
import type { OrderDialogName } from "./use-order-dialogs";

type Params = {
  activeDialog: OrderDialogName | "create" | null;
  target: Order | null;
  /** Gọi đúng một lần khi đơn đang theo dõi chuyển từ chờ thanh toán sang đã nhận tiền. */
  onPaid: (order: Order) => void;
};

const isPollingDialog = (dialog: Params["activeDialog"]) =>
  dialog === "create" || dialog === "qr" || dialog === "detail";

/**
 * Tải chi tiết đơn cho các hộp thoại đang mở và tự poll mỗi 3 giây khi đơn còn chờ thanh toán (ACTIVE, chưa hết hạn).
 * Tự dừng khi ẩn tab, đóng hộp thoại, quá hạn hoặc đơn rời ACTIVE; tự làm mới danh sách và mở modal thành công ngay khi tiền về.
 */
export function useOrderPaymentWatch({ activeDialog, target, onPaid }: Params) {
  const queryClient = useQueryClient();
  const onPaidRef = useRef(onPaid);
  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  const isOpenWithOrder = Boolean(
    target && (activeDialog === "create" || activeDialog === "qr" || activeDialog === "detail" || activeDialog === "cancel"),
  );
  const canPoll = Boolean(target && isPollingDialog(activeDialog));

  // Khi vừa tạo đơn (POST thành công đã nạp cache detail), giữ staleTime = 3s để không gọi GET thừa ngay lập tức;
  // sau 3s refetchInterval bắt đầu nhịp poll đầu tiên.
  const query = useQuery({
    ...orderQueries.detail(target?.id ?? ""),
    enabled: isOpenWithOrder,
    staleTime: activeDialog === "create" ? ORDER_PAYMENT_POLL_MS : 0,
    refetchInterval: (current) => {
      if (!canPoll) return false;
      const latest = current.state.data ?? target;
      return shouldPollOrderPayment(latest) ? ORDER_PAYMENT_POLL_MS : false;
    },
    refetchIntervalInBackground: false,
  });

  // Ghi nhận xem phiên mở dialog hiện tại có bắt đầu từ trạng thái chưa thanh toán hay không,
  // để mở "Xem chi tiết" của đơn đã SUCCESS từ trước KHÔNG tự bật modal Thanh toán thành công.
  const sessionKey = target && canPoll ? `${activeDialog}:${target.id}` : null;
  const targetId = target?.id ?? null;
  const targetStatus = target?.status ?? null;
  const sessionRef = useRef<{ key: string | null; awaitingPayment: boolean; notified: boolean }>({
    key: null,
    awaitingPayment: false,
    notified: false,
  });

  const latest = query.data;
  useEffect(() => {
    if (sessionRef.current.key !== sessionKey) {
      sessionRef.current = {
        key: sessionKey,
        awaitingPayment: Boolean(targetStatus && !isOrderPaid(targetStatus)),
        notified: false,
      };
    }
    const state = sessionRef.current;
    if (!state.key || !state.awaitingPayment || state.notified || !latest || latest.id !== targetId) return;
    if (isOrderPaid(latest.status)) {
      state.notified = true;
      void queryClient.invalidateQueries({ queryKey: ["orders", "list"] });
      onPaidRef.current(latest);
      return;
    }
    // Đơn hết hạn / bị hủy / thất bại trong lúc mở QR -> làm mới danh sách phía sau.
    if (latest.status !== "ACTIVE" && latest.status !== "PENDING") {
      state.notified = true;
      void queryClient.invalidateQueries({ queryKey: ["orders", "list"] });
    }
  }, [sessionKey, targetId, targetStatus, latest, queryClient]);

  return query;
}
