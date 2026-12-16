"use client";

import { ConfirmModal } from "@/components/modal/ConfirmModal";
import { usePreservedValue } from "@/lib/hooks/use-preserved-value";
import type { MerchantUser } from "../schemas/user.schema";
import { UserIdentity } from "./UserIdentity";
import { nameOf } from "../utils/user-view";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: MerchantUser | null;
  isPending: boolean;
  error?: string;
  onConfirm: () => void;
}

export function UserUnlockDialog({ open, onOpenChange, user, isPending, error, onConfirm }: Props) {
  const shown = usePreservedValue(user);
  if (!shown) return null;

  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      // SRS "Confirm Modal — Mở khóa User" (srs.md dòng 11696): không cần lý do mở khóa.
      title="Xác nhận mở khóa User"
      description="User đăng nhập lại được sau khi mở khóa. Nhóm quyền và phạm vi giữ nguyên."
      confirmVariant="solid"
      confirmLabel="Xác nhận mở khóa"
      cancelLabel="Hủy bỏ"
      isLoading={isPending}
      onConfirm={onConfirm}
    >
      <div className="rounded-xl border border-border bg-page px-3.5 py-3">
        <UserIdentity name={nameOf(shown)} email={shown.email} />
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </ConfirmModal>
  );
}
