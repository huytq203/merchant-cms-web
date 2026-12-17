"use client";

import { useState } from "react";
import { ConfirmModal } from "@/components/modal/ConfirmModal";
import { usePreservedValue } from "@/lib/hooks/use-preserved-value";
import { DangerNotice } from "@/components/modal/ReasonConfirmModal";
import { REASON_MAX_LENGTH, REASON_MIN_LENGTH, reasonSchema } from "@/lib/schemas/reason";
import type { SessionMerchant } from "@/types/auth";
import type { MerchantUser } from "../schemas/user.schema";
import { UserIdentity } from "./UserIdentity";
import { UserMerchantLine } from "./UserMerchantLine";
import { nameOf } from "../utils/user-view";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: MerchantUser | null;
  /** Code and name of the caller's merchants, to name the Merchant the user manages (SRS 11650). */
  merchants?: SessionMerchant[];
  isPending: boolean;
  error?: string;
  onConfirm: (reason: string) => void;
}

/** Câu chữ theo SRS "Confirm Modal — Khóa User" (srs.md dòng 11641–11662). */
const SHORT_REASON_MESSAGE = "Lý do phải có ít nhất 10 ký tự.";

export function UserLockDialog({ open, onOpenChange, user, merchants = [], isPending, error, onConfirm }: Props) {
  const shown = usePreservedValue(user);
  const [reason, setReason] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setReason("");
  }
  const valid = reasonSchema.safeParse(reason).success;
  if (!shown) return null;

  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      title="Xác nhận khóa User"
      description="User sẽ không đăng nhập được cho đến khi được mở khóa; mọi phiên đăng nhập hiện tại bị đăng xuất."
      reasonLabel="Lý do khóa"
      reasonPlaceholder="Nhập lý do khóa tài khoản.."
      reasonValue={reason}
      onReasonChange={setReason}
      reasonMaxLength={REASON_MAX_LENGTH}
      reasonError={reason && reason.trim().length < REASON_MIN_LENGTH ? SHORT_REASON_MESSAGE : undefined}
      confirmLabel="Xác nhận khóa"
      cancelLabel="Hủy bỏ"
      confirmDisabled={!valid}
      isLoading={isPending}
      onConfirm={() => onConfirm(reason.trim())}
    >
      <div className="rounded-xl border border-border bg-page px-3.5 py-3">
        <UserIdentity name={nameOf(shown)} email={shown.email} />
        <UserMerchantLine user={shown} merchants={merchants} />
      </div>
      <DangerNotice>Khóa tài khoản sẽ chặn truy cập tất cả Merchant và Ví của User</DangerNotice>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </ConfirmModal>
  );
}
