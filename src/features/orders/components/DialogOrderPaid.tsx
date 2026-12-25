"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button/Button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog/Dialog";
import { formatAmount, formatDate } from "@/lib/utils/helper";
import type { Order } from "../types/types";
import { customerFeeAmount, customerPayableAmount } from "../utils/order-mapper";

type Props = {
  order: Order | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onViewDetail: (order: Order) => void;
  /** Có mặt khi người dùng có quyền CREATE_ORDER. */
  onCreateAnother?: () => void;
};

/**
 * Modal xác nhận thanh toán thành công khi hệ thống nhận được tiền cho đơn đang chờ quét QR.
 * Ẩn mã QR để tránh quét nhầm lần hai, tóm tắt số tiền khách trả, phí và thực nhận của merchant.
 */
export function DialogOrderPaid({ order, open, onOpenChange, onViewDetail, onCreateAnother }: Props) {
  if (!order) return null;
  const payable = customerPayableAmount(order);
  const customerFee = customerFeeAmount(order);
  const feeText = customerFee > 0 ? `+${formatAmount(customerFee)}` : "Miễn phí";
  const settled = order.status === "SUCCESS";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" className="overflow-hidden">
        <DialogHeader className="items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
            <Check size={30} strokeWidth={2.5} aria-hidden="true" />
          </span>
          <DialogTitle>Thanh toán thành công</DialogTitle>
          <DialogDescription role="status">
            {settled
              ? `Đơn hàng ${order.orderCode} đã được thanh toán.`
              : `Đã nhận tiền cho đơn ${order.orderCode}, hệ thống đang ghi có vào số dư.`}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="-mx-1 space-y-4 px-1 pb-1">
          <div className="rounded-xl border border-border bg-muted p-4 text-center">
            <p className="text-xs text-muted-foreground">Tổng khách đã thanh toán</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-primary">{formatAmount(payable)}</p>
          </div>

          <dl className="space-y-2.5 rounded-xl border border-border bg-card p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Mã đơn hàng</dt>
              <dd className="font-mono font-semibold text-foreground">{order.orderCode}</dd>
            </div>
            {order.transactionCode ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Mã giao dịch</dt>
                <dd className="font-mono font-semibold text-foreground">{order.transactionCode}</dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Giá trị đơn hàng</dt>
              <dd className="font-mono font-semibold tabular-nums text-foreground">{formatAmount(order.amount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                Phí giao dịch <span className="text-xs">(đã gồm VAT)</span>
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-foreground">{feeText}</dd>
            </div>
            {order.netAmount != null ? (
              <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5">
                <dt className="text-muted-foreground">Thực nhận</dt>
                <dd className="font-mono font-semibold tabular-nums text-foreground">{formatAmount(order.netAmount)}</dd>
              </div>
            ) : null}
            {order.paidAt ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Thời gian thanh toán</dt>
                <dd className="font-semibold tabular-nums text-foreground">{formatDate(order.paidAt)}</dd>
              </div>
            ) : null}
          </dl>
        </DialogBody>

        <DialogFooter className="grid grid-cols-1 gap-2.5 pt-4 sm:grid-cols-2">
          <Button type="button" variant="outline" className="w-full" onClick={() => onViewDetail(order)}>
            Xem chi tiết
          </Button>
          {onCreateAnother ? (
            <Button type="button" variant="solid" className="w-full" onClick={onCreateAnother}>
              Tạo đơn khác
            </Button>
          ) : (
            <Button type="button" variant="solid" className="w-full" onClick={() => onOpenChange(false)}>
              Đóng
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
