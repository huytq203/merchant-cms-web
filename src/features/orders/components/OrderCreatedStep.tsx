"use client";

import { Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button/Button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog/Dialog";
import { formatAmount } from "@/lib/utils/helper";
import { useNow } from "../hooks/use-now";
import type { Order } from "../types/types";
import {
  ISSUANCE_PENDING_QR_TEXT,
  customerFeeAmount,
  customerPayableAmount,
  isIssuancePending,
} from "../utils/order-mapper";
import { OrderQrPanel } from "./OrderQrPanel";

type Props = { order: Order; onViewDetail: () => void; onCreateAnother: () => void };

/**
 * Kết quả sau khi tạo đơn: mã QR và bảng tiền theo góc nhìn khách thanh toán (Base 6641061).
 * Khách chịu phí (`feeBearer = SENDER`) hiện `+phí` và tổng `amount + fee`; merchant chịu phí hiện `Miễn phí`
 * và tổng đúng bằng giá trị đơn. Đơn `issuanceStatus = PENDING` chưa có QR thì hiện câu chờ để Làm mới sau.
 */
export function OrderCreatedStep({ order, onViewDetail, onCreateAnother }: Props) {
  const now = useNow(true);
  const pending = isIssuancePending(order) && !order.qrCode;
  const customerFee = customerFeeAmount(order);
  const payable = customerPayableAmount(order);
  const feeText = customerFee > 0 ? `+${formatAmount(customerFee)}` : "Miễn phí";
  const discountAmount = order.feeDiscountAmount ?? 0;
  const hasDiscount = discountAmount > 0;
  const hasVoucher = Boolean(order.voucherCode) || hasDiscount;

  return (
    <>
      <DialogHeader className="items-center text-center">
        {pending ? (
          <span className="flex size-12 items-center justify-center rounded-full bg-warning-soft text-warning">
            <Clock size={26} aria-hidden="true" />
          </span>
        ) : (
          <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
            <Check size={26} aria-hidden="true" />
          </span>
        )}
        <DialogTitle>Đã tạo đơn {order.orderCode}</DialogTitle>
        <DialogDescription>
          {pending ? "Đơn đã được ghi nhận, hệ thống đang tạo mã thanh toán." : "Đưa mã QR này cho khách quét để thanh toán."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="-mx-1 space-y-4 px-1 pb-1">
        {order.qrCode ? <OrderQrPanel order={order} qrValue={order.qrCode} now={now} /> : null}
        {pending ? (
          <p role="status" className="text-center text-sm text-muted-foreground">
            {ISSUANCE_PENDING_QR_TEXT}
          </p>
        ) : order.status === "ACTIVE" ? (
          <p role="status" className="text-center text-xs text-muted-foreground">
            Tự động cập nhật khi khách thanh toán thành công
          </p>
        ) : null}
        <dl className="space-y-2.5 rounded-xl border border-border bg-muted p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Giá trị đơn hàng</dt>
            <dd className="font-mono font-semibold tabular-nums text-foreground">{formatAmount(order.amount)}</dd>
          </div>
          {hasVoucher && order.originalFeeAmount != null ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                Phí giao dịch gốc <span className="text-xs">(đã gồm VAT)</span>
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-muted-foreground line-through">
                {formatAmount(order.originalFeeAmount)}
              </dd>
            </div>
          ) : null}
          {order.voucherCode ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Mã giảm phí</dt>
              <dd className="font-mono font-semibold text-foreground">{order.voucherCode}</dd>
            </div>
          ) : null}
          {hasDiscount ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Giảm phí</dt>
              <dd className="font-mono font-semibold tabular-nums text-success">−{formatAmount(discountAmount)}</dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">
              {hasDiscount ? "Phí sau giảm" : "Phí giao dịch"} <span className="text-xs">(đã gồm VAT)</span>
            </dt>
            <dd className="font-mono font-semibold tabular-nums text-foreground">{feeText}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5">
            <dt className="font-semibold text-foreground">Tổng khách thanh toán</dt>
            <dd className="font-mono text-lg font-bold tabular-nums text-primary">{formatAmount(payable)}</dd>
          </div>
        </dl>
      </DialogBody>
      <DialogFooter className="grid grid-cols-1 gap-2.5 pt-4 sm:grid-cols-2">
        <Button type="button" variant="outline" className="w-full" onClick={onViewDetail}>
          Xem chi tiết
        </Button>
        <Button type="button" variant="solid" className="w-full" onClick={onCreateAnother}>
          Tạo đơn khác
        </Button>
      </DialogFooter>
    </>
  );
}
