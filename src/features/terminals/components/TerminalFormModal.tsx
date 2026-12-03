"use client";

import { useState } from "react";
import { FormModal } from "@/components/modal/FormModal";
import { readLoadedVersion } from "@/lib/http/optimistic-lock";
import { useTerminalForm } from "../hooks/use-terminal-form";
import type { TerminalFormValues } from "../schemas";
import type { TerminalDetail } from "../types";
import { TerminalContactFields, TerminalIdentityFields } from "./TerminalFormFields";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detail?: TerminalDetail | null;
  /** `loadedVersion`: version QT-11 chốt lúc mở form (undefined khi tạo mới hoặc BE không trả). */
  onSubmit: (values: TerminalFormValues, loadedVersion?: number) => Promise<void>;
  isSubmitting: boolean;
  error?: string;
};

export function TerminalFormModal({ open, onOpenChange, detail, onSubmit, isSubmitting, error }: Props) {
  // QT-11: chốt version lúc mở form. Chi tiết có thể được nạp lại ngầm khi form đang mở; lấy version mới lúc Lưu sẽ ghi
  // đè thay đổi người dùng chưa thấy. Sau xung đột 1006 form được dựng lại (đổi key) nên chốt lại từ bản mới.
  const [loadedVersion] = useState(() => readLoadedVersion(detail?.version));
  const form = useTerminalForm(detail, (values) => onSubmit(values, loadedVersion));

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={detail ? "Sửa Terminal" : "Thêm Terminal"}
      description={detail ? detail.tid : "Mã Terminal do hệ thống cấp sau khi tạo."}
      submitLabel={detail ? "Lưu thay đổi" : "Thêm Terminal"}
      isSubmitting={isSubmitting}
      error={error}
      onSubmit={() => form.submit()}
    >
      <div className="flex flex-col gap-6">
        <TerminalIdentityFields values={form.values} errors={form.errors} change={form.change} detail={detail} />
        <TerminalContactFields values={form.values} errors={form.errors} change={form.change} />
      </div>
    </FormModal>
  );
}
