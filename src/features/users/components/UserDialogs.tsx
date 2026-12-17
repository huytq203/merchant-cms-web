"use client";

import type { SessionMerchant } from "@/types/auth";
import { DetailDeepLink } from "@/components/modal";
import { useDetailParam } from "@/hooks/use-detail-param";
import { userQueries } from "../user-queries";
import { usePreservedValue } from "@/lib/hooks/use-preserved-value";
import type { useUserActions } from "../hooks/use-user-actions";
import { useScopeProposal } from "../hooks/use-scope-proposal";
import type { UserDialogsState } from "../hooks/use-user-dialogs";
import { UserDetailModal } from "./UserDetailModal";
import { UserLockDialog } from "./UserLockDialog";
import { UserModal } from "./UserModal";
import { UserResetPasswordDialog } from "./UserResetPasswordDialog";
import { UserUnlockDialog } from "./UserUnlockDialog";
import { userStatusOf } from "../utils/user-view";

type Actions = ReturnType<typeof useUserActions>;

interface Props {
  dialogs: UserDialogsState;
  openFor: UserDialogsState["openFor"];
  actions: Actions;
  merchantId: string;
  merchantIds: string[];
  merchants?: SessionMerchant[];
  actorId: string;
  canApproveScope: boolean;
}

interface SectionProps extends Pick<Props, "dialogs" | "actions" | "openFor" | "actorId"> {
  onOpenChange: (open: boolean) => void;
}

function UserFormDialog({ dialogs, actions, onOpenChange, merchantId, merchantIds, merchants, actorId }: SectionProps & Pick<Props, "merchantId" | "merchantIds" | "merchants">) {
  const { activeDialog, target } = dialogs;
  const { saveAction } = actions;

  return (
    <UserModal
      open={activeDialog === "create" || activeDialog === "edit"}
      onOpenChange={onOpenChange}
      merchantId={merchantId}
      merchantIds={merchantIds}
      merchants={merchants}
      actorId={actorId}
      user={activeDialog === "edit" ? target : null}
      isSubmitting={saveAction.isSaving}
      emailError={saveAction.emailError}
      error={saveAction.error}
      onSubmit={(values) => void saveAction.save(target, values)}
    />
  );
}

function UserDetailDialog({ dialogs, actions, openFor, actorId, onOpenChange, merchants, canApproveScope }: SectionProps & Pick<Props, "merchants" | "canApproveScope">) {
  const { target } = dialogs;
  const { commandAction } = actions;
  const shown = usePreservedValue(target);
  const proposal = useScopeProposal(shown?.id, dialogs.activeDialog === "detail");
  const loadError = proposal.error ? proposal.error.message : undefined;
  const reviewId = shown?.id;

  return (
    <UserDetailModal
      open={dialogs.activeDialog === "detail"}
      onOpenChange={onOpenChange}
      user={target}
      actorId={actorId}
      merchants={merchants}
      proposal={proposal.data ?? null}
      proposalError={loadError ?? commandAction.error}
      isPending={commandAction.isScopePending}
      canApproveScope={canApproveScope}
      onApprove={() => {
        if (reviewId) void commandAction.approveScopeProposal(reviewId);
      }}
      onReject={(reason) => {
        if (reviewId) void commandAction.rejectScopeProposal(reviewId, reason);
      }}
      onReset={() => {
        if (target) openFor("reset", target);
      }}
      onToggleLock={() => {
        if (target) openFor(userStatusOf(target) === "LOCKED" ? "unlock" : "lock", target);
      }}
      onEdit={shown?.id === actorId ? undefined : () => {
        if (target) openFor("edit", target);
      }}
    />
  );
}

function UserCommandDialogs({ dialogs, actions, actorId, onOpenChange, merchants }: SectionProps & Pick<Props, "merchants">) {
  const { activeDialog, target } = dialogs;
  const { commandAction } = actions;

  return (
    <>
      <UserLockDialog
        open={activeDialog === "lock"}
        onOpenChange={onOpenChange}
        user={target}
        merchants={merchants}
        isPending={commandAction.pending.lock}
        error={commandAction.error}
        onConfirm={(reason) => {
          if (target) void commandAction.confirm("lock", target.id, { command: "lock", reason });
        }}
      />
      <UserUnlockDialog
        open={activeDialog === "unlock"}
        onOpenChange={onOpenChange}
        user={target}
        isPending={commandAction.pending.unlock}
        error={commandAction.error}
        onConfirm={() => {
          if (target) void commandAction.confirm("unlock", target.id);
        }}
      />
      <UserResetPasswordDialog
        open={activeDialog === "reset"}
        onOpenChange={onOpenChange}
        user={target}
        actorId={actorId}
        merchants={merchants}
        isPending={commandAction.pending.resetPassword}
        error={commandAction.error}
        onConfirm={() => {
          if (target) void commandAction.requestPasswordReset(target);
        }}
      />
    </>
  );
}

export function UserDialogs({ dialogs, openFor, actions, merchantId, merchantIds, merchants, actorId, canApproveScope }: Props) {
  const { closeDetail } = useDetailParam();
  const onOpenChange = (open: boolean) => {
    if (open) return;
    actions.closeDialogs();
    closeDetail();
  };
  const section = { dialogs, actions, openFor, actorId, onOpenChange };

  return (
    <>
      <UserFormDialog {...section} merchantId={merchantId} merchantIds={merchantIds} merchants={merchants} />
      <UserDetailDialog {...section} merchants={merchants} canApproveScope={canApproveScope} />
      <UserCommandDialogs {...section} merchants={merchants} />
      {/* `?detail=<id>` từ thông báo/push: tải người dùng rồi mở hộp chi tiết ở trên. */}
      <DetailDeepLink query={userQueries.detail} onLoaded={(user) => openFor("detail", user)} />
    </>
  );
}
