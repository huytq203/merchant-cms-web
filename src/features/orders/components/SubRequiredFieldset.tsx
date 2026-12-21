"use client";

import { useId, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip/Tooltip";
import { cn } from "@/lib/utils/cn";

type Props = {
  /** true khi chưa chọn Sub-merchant: mọi trường bên trong bị disable và bôi xám. */
  locked: boolean;
  /** Tên nhóm cho trình đọc màn hình. */
  label: string;
  children: ReactNode;
};

const LOCKED_HINT = "Vui lòng chọn Sub-merchant trước";

/**
 * Nhóm các trường phụ thuộc Sub-merchant trên form tạo đơn (chốt 18/12/2026): chưa chọn Sub thì bôi xám, disable cả
 * nhóm qua `<fieldset disabled>`, và rê chuột vào bất kỳ chỗ nào trong nhóm hiện tooltip nhắc chọn Sub. Không dùng lớp
 * phủ hay khung thông báo riêng. Tooltip gắn lên cả `fieldset` vì trường bị disable không nhận được sự kiện rê chuột;
 * khi khóa, con của nhóm bỏ nhận sự kiện chuột (`pointer-events-none`) để rê lên chính ô bị disable cũng tới `fieldset`.
 */
export function SubRequiredFieldset({ locked, label, children }: Props) {
  // Tooltip chỉ đến được người dùng chuột; trình đọc màn hình nhận cùng câu qua aria-describedby (không hiện ra màn hình).
  const hintId = useId();
  return (
    <Tooltip disabled={!locked}>
      <TooltipTrigger
        render={
          <fieldset
            disabled={locked}
            aria-label={label}
            aria-describedby={locked ? hintId : undefined}
            className={cn("min-w-0 space-y-4", locked && "cursor-not-allowed opacity-60 *:pointer-events-none")}
          />
        }
      >
        {locked ? <span id={hintId} className="sr-only">{LOCKED_HINT}</span> : null}
        {children}
      </TooltipTrigger>
      <TooltipContent side="top">{LOCKED_HINT}</TooltipContent>
    </Tooltip>
  );
}
