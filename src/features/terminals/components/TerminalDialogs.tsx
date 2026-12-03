"use client";

import { useQuery } from "@tanstack/react-query";
import { fromTerminalOverviewMethods } from "@/features/payment-methods/utils/payment-method-availability";
import { terminalQueries } from "../terminal-queries";
import type { useTerminalActions } from "../hooks/use-terminal-actions";
import type { TerminalDialogs as Dialogs } from "../hooks/use-terminal-dialogs";
import { TerminalDetailModal } from "./TerminalDetailModal";
import { TerminalFormModal } from "./TerminalFormModal";
import { TerminalLockModal } from "./TerminalLockModal";

type Props = {
  dialogs: Dialogs;
  actions: ReturnType<typeof useTerminalActions>;
  canManage: boolean;
};

export function TerminalDialogs({ dialogs, actions, canManage }: Props) {
  const { activeDialog, target } = dialogs;
  const detail = useQuery({
    ...terminalQueries.detail(target?.id ?? ""),
    enabled: Boolean(target) && (activeDialog === "edit" || activeDialog === "detail"),
  });
  const overview = useQuery({
    ...terminalQueries.overview(target?.id ?? ""),
    enabled: Boolean(target) && activeDialog === "detail",
  });
  const onOpenChange = (open: boolean) => {
    if (!open) actions.closeDialog();
  };
  const isEditing = activeDialog === "edit";
  const isUnlocking = activeDialog === "unlock";
  const lockMutation = isUnlocking ? actions.unlock : actions.lock;

  return (
    <>
      <TerminalDetailModal
        title={isEditing ? "Sửa Terminal" : undefined}
        open={activeDialog === "detail" || (isEditing && !detail.data)}
        onOpenChange={onOpenChange}
        detail={detail.data}
        paymentMethods={overview.data ? fromTerminalOverviewMethods(overview.data.paymentMethods) : undefined}
        error={detail.error?.message}
        onEdit={canManage && target ? () => dialogs.openFor("edit", target) : undefined}
        onLock={canManage && target ? () => dialogs.openFor("lock", target) : undefined}
        onUnlock={canManage && target ? () => dialogs.openFor("unlock", target) : undefined}
      />
      {(activeDialog === "create" || (isEditing && detail.data)) && (
        <TerminalFormModal
          key={detail.data?.id ?? "create"}
          open
          onOpenChange={onOpenChange}
          detail={isEditing ? detail.data : null}
          onSubmit={(values) => actions.submitSave(isEditing && detail.data ? { ...values, version: detail.data.version ?? 0 } : values)}
          isSubmitting={actions.save.isPending}
          error={actions.save.error?.message}
        />
      )}
      <TerminalLockModal
        open={activeDialog === "lock" || isUnlocking}
        onOpenChange={onOpenChange}
        target={target}
        action={isUnlocking ? "unlock" : "lock"}
        onConfirm={isUnlocking ? actions.confirmUnlock : actions.confirmLock}
        isSubmitting={lockMutation.isPending}
        error={lockMutation.error?.message}
      />
    </>
  );
}
