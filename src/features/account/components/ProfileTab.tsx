import type { ReactNode } from "react";
import type { SessionUser } from "@/types/auth";

interface Props { user: SessionUser }

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words font-medium">{children}</dd>
    </div>
  );
}

/** Chỉ xem: BE chưa có API cập nhật thông tin tài khoản merchant, nên không có nút lưu. */
export function ProfileTab({ user }: Props) {
  return (
    <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
      <Field label="Họ và tên">{user.fullName || user.username}</Field>
      <Field label="Số điện thoại">{user.phone || "—"}</Field>
      <Field label="Email">{user.email || "—"}</Field>
    </dl>
  );
}
