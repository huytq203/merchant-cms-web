"use client";

import { DangerNotice, ReasonConfirmModal, type ReasonConfirmModalProps } from "@/components/modal/ReasonConfirmModal";
import type { SubMerchantRow } from "../types";
import { LockBalanceLine } from "./LockBalanceLine";

export type ReasonDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void | Promise<void>;
  isLoading?: boolean;
  error?: string | null;
  /** The Sub-merchant being changed, named in the dialog so the action is never ambiguous. */
  target?: Pick<SubMerchantRow, "id" | "code" | "name"> | null;
};

type Copy = Pick<ReasonConfirmModalProps, "title" | "description" | "reasonLabel" | "reasonPlaceholder" | "confirmLabel" | "confirmVariant" | "notice">;

/** Tiêu đề, placeholder và cảnh báo theo SRS "Khóa/mở khóa sub-merchant" (srs.md dòng 9339–9404); lý do 10–500 cả hai chiều. */
export const lockCopy: Copy = {
  title: "Khóa Sub-Merchant",
  description: "Sub-merchant ngừng nhận thanh toán và không tạo được lệnh rút cho đến khi được mở khóa. Các terminal trực thuộc bị khóa theo.",
  reasonLabel: "Lý do khóa",
  reasonPlaceholder: "Nhập lý do khóa..",
  confirmLabel: "Khóa Sub-merchant",
  confirmVariant: "danger",
  notice: <DangerNotice>Hành động này sẽ làm gián đoạn việc thanh toán tại điểm bán. Các giao dịch đang diễn ra có thể bị hủy.</DangerNotice>,
};

export const unlockCopy: Copy = {
  title: "Mở khóa Sub-Merchant",
  description: "Sub-merchant nhận thanh toán trở lại sau khi mở khóa; terminal chỉ bị khóa theo Sub-merchant cũng được mở theo.",
  reasonLabel: "Lý do mở khóa",
  reasonPlaceholder: "Nhập lý do mở khóa..",
  confirmLabel: "Mở khóa",
  confirmVariant: "solid",
};

export function ReasonDialog({ copy, target, ...rest }: ReasonDialogProps & { copy: Copy }) {
  return <ReasonConfirmModal {...copy} {...rest} target={target ? { title: target.name, subtitle: target.code } : null} />;
}

/** The balance line needs VIEW_BALANCE; without it the dialog shows no balance rather than a figure it cannot read. */
export function DialogActive({ canViewBalance = false, ...props }: ReasonDialogProps & { canViewBalance?: boolean }) {
  const balanceOf = canViewBalance && props.open ? props.target?.id : undefined;
  const copy: Copy = balanceOf
    ? { ...lockCopy, notice: <><LockBalanceLine subMerchantId={balanceOf} />{lockCopy.notice}</> }
    : lockCopy;
  return <ReasonDialog copy={copy} {...props} />;
}
