import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { orderQueries } from "../order-queries";
import type { Order } from "../types/types";
import {
  ORDER_PAYMENT_POLL_MS,
  isOrderPaid,
  isOrderSettling,
  shouldPollOrderPayment,
} from "../utils/order-mapper";
import type { OrderDialogName } from "./use-order-dialogs";

type Params = {
  activeDialog: OrderDialogName | "create" | null;
  target: Order | null;
  /** Gọi đúng một lần khi đơn đang theo dõi chuyển từ chờ thanh toán sang đã nhận tiền. */
  onPaid: (order: Order) => void;
};

const isAwaitingDialog = (dialog: Params["activeDialog"]) =>
  dialog === "create" || dialog === "qr" || dialog === "detail";

/**
 * Tải chi tiết đơn cho các hộp thoại đang mở và tự poll mỗi 3 giây khi đơn còn chờ thanh toán (ACTIVE, chưa hết hạn)
 * hoặc đã nhận tiền nhưng đang ghi có (PAYMENT_CONFIRMED / CREDIT_*).
 * Tự dừng khi ẩn tab, đóng hộp thoại, quá hạn hoặc đơn chốt xong; tự làm mới bảng đơn và mở modal thành công khi tiền về.
 */
export function useOrderPaymentWatch({ activeDialog, target, onPaid }: Params) {
  const queryClient = useQueryClient();
  const onPaidRef = useRef(onPaid);
  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  const watchSettlingInPaid = activeDialog === "paid" && Boolean(target && isOrderSettling(target.status));
  const isOpenWithOrder = Boolean(
    target &&
      (activeDialog === "create" ||
        activeDialog === "qr" ||
        activeDialog === "detail" ||
        activeDialog === "cancel" ||
        watchSettlingInPaid),
  );
  const canPollPayment = Boolean(target && isAwaitingDialog(activeDialog));
  const canPollSettling = Boolean(target && (activeDialog === "paid" || activeDialog === "detail"));

  // Khi vừa tạo đơn hoặc vừa chuyển sang modal paid, giữ staleTime = 3s để không gọi GET thừa ngay lập tức;
  // sau 3s refetchInterval bắt đầu nhịp poll kế tiếp.
  const query = useQuery({
    ...orderQueries.detail(target?.id ?? ""),
    enabled: isOpenWithOrder,
    staleTime: activeDialog === "create" || activeDialog === "paid" ? ORDER_PAYMENT_POLL_MS : 0,
    refetchInterval: (current) => {
      const latest = current.state.data ?? target;
      if (!latest) return false;
      if (canPollPayment && shouldPollOrderPayment(latest)) return ORDER_PAYMENT_POLL_MS;
      if (canPollSettling && isOrderSettling(latest.status)) return ORDER_PAYMENT_POLL_MS;
      return false;
    },
    refetchIntervalInBackground: false,
  });

  // Ghi nhận trạng thái bắt đầu của phiên mở dialog:
  // - awaitingPayment: chỉ bật modal Thanh toán thành công khi đơn chuyển từ chưa trả -> đã trả.
  // - awaitingSettlement: làm mới bảng ngay khi đơn đang ghi có (CREDIT_*) chốt sang SUCCESS.
  const sessionKey = target && (canPollPayment || canPollSettling) ? `${activeDialog}:${target.id}` : null;
  const targetId = target?.id ?? null;
  const targetStatus = target?.status ?? null;
  const sessionRef = useRef<{
    key: string | null;
    awaitingPayment: boolean;
    awaitingSettlement: boolean;
    paidNotified: boolean;
    settledRefreshed: boolean;
  }>({
    key: null,
    awaitingPayment: false,
    awaitingSettlement: false,
    paidNotified: false,
    settledRefreshed: false,
  });

  const latest = query.data;
  useEffect(() => {
    if (sessionRef.current.key !== sessionKey) {
      sessionRef.current = {
        key: sessionKey,
        awaitingPayment: Boolean(canPollPayment && targetStatus && !isOrderPaid(targetStatus)),
        awaitingSettlement: Boolean(canPollSettling && targetStatus && isOrderSettling(targetStatus)),
        paidNotified: false,
        settledRefreshed: false,
      };
    }
    const state = sessionRef.current;
    if (!state.key || !latest || latest.id !== targetId) return;

    if (state.awaitingPayment && !state.paidNotified) {
      if (isOrderPaid(latest.status)) {
        state.paidNotified = true;
        void queryClient.invalidateQueries({ queryKey: ["orders", "list"] });
        onPaidRef.current(latest);
        return;
      }
      if (latest.status !== "ACTIVE" && latest.status !== "PENDING") {
        state.paidNotified = true;
        void queryClient.invalidateQueries({ queryKey: ["orders", "list"] });
        return;
      }
    }

    if (state.awaitingSettlement && !state.settledRefreshed && !isOrderSettling(latest.status)) {
      state.settledRefreshed = true;
      void queryClient.invalidateQueries({ queryKey: ["orders", "list"] });
    }
  }, [sessionKey, canPollPayment, canPollSettling, targetId, targetStatus, latest, queryClient]);

  return query;
}
