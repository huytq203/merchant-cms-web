"use client";

import { DangerNotice, ReasonConfirmModal } from "@/components/modal/ReasonConfirmModal";
import type { TerminalRow } from "../types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: TerminalRow | null;
  action: "lock" | "unlock";
  onConfirm: (reason: string) => Promise<void>;
  isSubmitting: boolean;
  error?: string;
};

/** SRS Khóa/mở khóa Terminal (srs.md dòng 9813–9905): khóa chặn giao dịch mới; mở khóa riêng chỉ gỡ cờ khóa trực tiếp. */
const copy = {
  lock: {
    title: "Khóa Terminal",
    description: "Cổng thanh toán từ chối mọi giao dịch mới qua Terminal này cho đến khi được mở khóa; giao dịch đang xử lý dở vẫn hoàn tất.",
    reasonLabel: "Lý do khóa",
    confirmLabel: "Khóa Terminal",
    confirmVariant: "danger",
    notice: <DangerNotice>Khóa sẽ chặn giao dịch mới qua Terminal.</DangerNotice>,
  },
  unlock: {
    title: "Mở khóa riêng Terminal",
    description: "Gỡ khóa riêng của Terminal để nhận giao dịch trở lại. Nếu Sub-merchant cha đang bị khóa, Terminal vẫn bị khóa cho tới khi Sub-merchant được mở khóa.",
    reasonLabel: "Lý do mở khóa",
    confirmLabel: "Mở khóa riêng",
    confirmVariant: "solid",
  },
} as const;

export function TerminalLockModal({ open, onOpenChange, target, action, onConfirm, isSubmitting, error }: Props) {
  const subtitle = [target?.tid, target?.subMerchantName].filter(Boolean).join("  ");

  return (
    <ReasonConfirmModal
      {...copy[action]}
      open={open}
      onOpenChange={onOpenChange}
      target={target ? { title: target.name, subtitle } : null}
      isLoading={isSubmitting}
      error={error}
      onConfirm={onConfirm}
    />
  );
}
