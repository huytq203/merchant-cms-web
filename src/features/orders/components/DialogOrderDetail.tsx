"use client";

import { DetailItem, DetailList, DetailModal, DetailSection } from "@/components/modal";
import { Notice } from "@/components/page/Notice";
import { Button } from "@/components/ui/button/Button";
import { formatAmount, formatDate } from "@/lib/utils/helper";
import { OrderStatusBadge } from "../columns/Order.column";
import { PAYMENT_METHOD_DISPLAY_OPTIONS, labelOf } from "../constants/Order.constants";
import { useNow } from "../hooks/use-now";
import type { Order } from "../types/types";
import {
  canCancelOrder,
  canRefundOrder,
  customerPayableAmount,
  isOrderQrExpired,
  isSenderFeeBearer,
  isUtilityOrder,
} from "../utils/order-mapper";
import { orderNote, utilityOrderNote } from "../utils/order-timeline";
import { OrderProgress } from "./OrderProgress";
import { OrderQrSection, type OrderQrSectionProps } from "./OrderQrSection";
import { OrderRefundActions } from "./OrderRefundActions";

type RefundProps = { canCreate: boolean; canView: boolean; onStart: (order: Order) => void };
type CancelProps = { canCancel: boolean; onStart: (order: Order) => void };
/** Tra soát (CREATE_DISPUTE): khiếu nại trên giao dịch của đơn, chỉ hiện khi đơn có mã giao dịch. */
type DisputeProps = { canCreate: boolean; onStart: () => void };
type Props = OrderQrSectionProps & { open: boolean; onOpenChange: (open: boolean) => void; refund: RefundProps; cancel: CancelProps; dispute: DisputeProps };

const money = (value: number | null | undefined) => (value == null ? "Chưa có" : formatAmount(value));
const named = (code: string | null | undefined, name: string | null | undefined, empty: string) =>
  code || name ? [code, name].filter(Boolean).join(" — ") : empty;

function OrderSummary({ order }: { order: Order }) {
  const payable = customerPayableAmount(order);
  const senderPays = isSenderFeeBearer(order) && payable !== order.amount;
  const discountAmount = order.feeDiscountAmount ?? 0;
  return (
    <div className="space-y-1 rounded-xl bg-secondary p-4">
      <p className="font-mono text-2xl font-bold tabular-nums text-brand-ink">{money(order.amount)}</p>
      <p className="text-sm text-muted-foreground">
        Thực nhận <b className="font-mono text-foreground">{money(order.netAmount)}</b> · Phí{" "}
        <b className="font-mono text-foreground">{money(order.feeAmount)}</b>
        {discountAmount > 0 ? (
          <>
            {" "}· Giảm phí <b className="font-mono text-success">−{formatAmount(discountAmount)}</b>
            {order.voucherCode ? <> ({order.voucherCode})</> : null}
          </>
        ) : null}
        {senderPays ? (
          <>
            {" "}· Khách thanh toán <b className="font-mono text-foreground">{money(payable)}</b>
          </>
        ) : null}
      </p>
    </div>
  );
}

function OrderFields({ order }: { order: Order }) {
  return (
    <DetailSection title="Thông tin đơn hàng">
      <DetailList>
        <DetailItem label="Nhận tiền về">{named(order.subMerchantCode, order.subMerchantName, "Chưa có")}</DetailItem>
        <DetailItem label="Terminal">{named(order.terminalCode, order.terminalName, "Không gắn Terminal")}</DetailItem>
        {isUtilityOrder(order) ? <DetailItem label="Loại đơn">Dịch vụ tiện ích</DetailItem> : null}
        <DetailItem label="Phương thức">{labelOf(PAYMENT_METHOD_DISPLAY_OPTIONS, order.acceptedPaymentMethod)}</DetailItem>
        {/* Không hiện ngân hàng nhận tiền: thuộc cấu hình phía FlexPay/Admin, merchant không chọn (chốt 21/12/2026). */}
        <DetailItem label="Ngày tạo">{formatDate(order.createdAt)}</DetailItem>
        <DetailItem label="Thời gian thanh toán">{order.paidAt ? formatDate(order.paidAt) : "—"}</DetailItem>
        {isUtilityOrder(order) ? null : (
          <DetailItem label="Hết hạn">{order.expiredAt ? formatDate(order.expiredAt) : "Không hết hạn"}</DetailItem>
        )}
        <DetailItem label="Mã giao dịch">{order.transactionCode || "Chưa có"}</DetailItem>
        {order.voucherCode ? (
          <DetailItem label="Mã giảm phí">
            {order.voucherTitle ? `${order.voucherCode} — ${order.voucherTitle}` : order.voucherCode}
          </DetailItem>
        ) : null}
        {(order.feeDiscountAmount ?? 0) > 0 ? (
          <DetailItem label="Giảm phí">
            <span className="font-mono text-success">−{formatAmount(order.feeDiscountAmount ?? 0)}</span>
          </DetailItem>
        ) : null}
        <DetailItem label="Đơn vị">{order.merchantName || "Chưa có"}</DetailItem>
        <DetailItem label="Hàng hóa / Sản phẩm" wide>
          {order.productName || "Chưa có"}
        </DetailItem>
        <DetailItem label="Nội dung thanh toán" wide>
          {order.orderDescription || "Chưa có"}
        </DetailItem>
      </DetailList>
    </DetailSection>
  );
}

function OrderSections({ order, qr, refund, cancel, dispute }: { order: Order; qr: OrderQrSectionProps; refund: RefundProps; cancel: CancelProps; dispute: DisputeProps }) {
  const now = useNow(order.status === "ACTIVE");
  const utility = isUtilityOrder(order);
  const note = utility
    ? utilityOrderNote(order.status)
    : orderNote(order.status, isOrderQrExpired(order, now) && !qr.justRefreshed, order.issuanceStatus);
  return (
    <div className="space-y-4">
      <OrderSummary order={order} />
      <OrderProgress status={order.status} origin={order.origin} />
      <Notice tone={note.tone}>{note.text}</Notice>
      <OrderRefundActions orderId={order.id} status={order.status} canCreate={refund.canCreate && canRefundOrder(order)} canView={refund.canView} onRefund={() => refund.onStart(order)} />
      {dispute.canCreate && order.transactionCode ? (
        <Button type="button" variant="outline" onClick={dispute.onStart}>Tra soát</Button>
      ) : null}
      {cancel.canCancel && canCancelOrder(order) ? (
        <Button type="button" variant="outline" onClick={() => cancel.onStart(order)}>Hủy đơn</Button>
      ) : null}
      {order.status === "ACTIVE" && !utility ? <OrderQrSection {...qr} /> : null}
      <OrderFields order={order} />
    </div>
  );
}

export function DialogOrderDetail({ open, onOpenChange, refund, cancel, dispute, ...qr }: Props) {
  const { order } = qr;
  return (
    <DetailModal
      open={open}
      onOpenChange={onOpenChange}
      header={{
        monogramInitials: order?.orderCode ?? "DH",
        title: "Chi tiết đơn hàng",
        code: order?.orderCode ?? "Chưa có mã",
        statusBadge: order ? <OrderStatusBadge status={order.status} origin={order.origin} /> : undefined,
      }}
      sections={order ? <OrderSections order={order} qr={qr} refund={refund} cancel={cancel} dispute={dispute} /> : null}
    />
  );
}
