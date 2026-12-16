"use client";

import { useState } from "react";
import { FileClock } from "lucide-react";
import { ConfirmModal } from "@/components/modal/ConfirmModal";
import { DetailSection } from "@/components/modal/DetailModal";
import { Badge } from "@/components/ui/badge/Badge";
import { Button } from "@/components/ui/button/Button";
import { Input } from "@/components/ui/input/Input";
import { proposalStatusLabels } from "../constants/user.constants";
import type { ScopeProposal } from "../schemas/user.schema";
import type { SessionMerchant } from "@/types/auth";
import { UserScopeItems } from "./UserScopeItems";

interface Props {
  proposal: ScopeProposal | null;
  /** Name (or email) of the user the proposal is for, named in the confirmation. */
  userLabel: string;
  merchants?: SessionMerchant[];
  error?: string;
  isPending: boolean;
  /** APPROVE_USER_SCOPE; without it the proposal is shown but cannot be decided. */
  canApproveScope: boolean;
  onApprove: () => void;
  onReject: (reason: string) => void;
}

const statusVariant = { PENDING_APPROVAL: "soft-warning", APPROVED: "soft-success", REJECTED: "soft-danger" } as const;

type Decision = "approve" | "reject";

type ReviewProps = Pick<Props, "isPending" | "onApprove" | "onReject" | "userLabel" | "merchants"> & { proposal: ScopeProposal };

const decisionCopy = {
  approve: {
    title: "Duyệt đề xuất phạm vi",
    describe: (label: string) => `Phạm vi truy cập của ${label} sẽ đổi ngay theo đề xuất dưới đây.`,
    confirmLabel: "Xác nhận duyệt",
    variant: "solid",
  },
  reject: {
    title: "Từ chối đề xuất phạm vi",
    describe: (label: string) => `${label} giữ nguyên phạm vi hiện tại. Lý do từ chối được lưu cùng đề xuất.`,
    confirmLabel: "Xác nhận từ chối",
    variant: "danger",
  },
} as const;

/** Approving or rejecting changes another user's access, so both go through a confirmation naming the user and the scope. */
function ReviewControls({ proposal, userLabel, merchants, isPending, onApprove, onReject }: ReviewProps) {
  const [reason, setReason] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const copy = decision ? decisionCopy[decision] : null;
  const confirm = () => {
    if (decision === "approve") onApprove();
    else onReject(reason.trim());
    setDecision(null);
  };

  return (
    <div className="space-y-3">
      <Input
        label="Lý do từ chối"
        placeholder="Nhập lý do nếu từ chối đề xuất"
        value={reason}
        maxLength={500}
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={!reason.trim() || isPending} onClick={() => setDecision("reject")}>
          Từ chối đề xuất
        </Button>
        <Button type="button" variant="solid" disabled={isPending} onClick={() => setDecision("approve")}>
          Duyệt đề xuất
        </Button>
      </div>
      <ConfirmModal
        open={copy !== null}
        onOpenChange={(open) => !open && setDecision(null)}
        title={copy?.title ?? ""}
        description={copy?.describe(userLabel) ?? ""}
        confirmLabel={copy?.confirmLabel}
        confirmVariant={copy?.variant}
        isLoading={isPending}
        onConfirm={confirm}
      >
        <div className="rounded-xl border border-border bg-page px-3.5 py-3">
          <p className="mb-2 font-semibold text-foreground">{userLabel}</p>
          <UserScopeItems user={proposal} merchants={merchants} />
        </div>
        {decision === "reject" ? <p className="text-sm text-muted-foreground">Lý do từ chối: {reason.trim()}</p> : null}
      </ConfirmModal>
    </div>
  );
}

function ProposalBody({ proposal, isPending, canApproveScope, onApprove, onReject, userLabel, merchants }: Omit<Props, "error"> & { proposal: ScopeProposal }) {
  return (
    <div className="space-y-2">
      <Badge variant={statusVariant[proposal.status]}>{proposalStatusLabels[proposal.status]}</Badge>
      <p className="text-sm">{proposal.requestReason}</p>
      <p className="text-sm text-muted-foreground">
        Phạm vi đề xuất: {proposal.merchantIds.length} merchant, {proposal.subMerchantIds.length} sub-merchant.
      </p>
      {proposal.decisionReason ? <p className="text-sm text-muted-foreground">{proposal.decisionReason}</p> : null}
      {canApproveScope && proposal.status === "PENDING_APPROVAL" ? (
        <ReviewControls
          proposal={proposal}
          userLabel={userLabel}
          merchants={merchants}
          isPending={isPending}
          onApprove={onApprove}
          onReject={onReject}
        />
      ) : null}
    </div>
  );
}

/** Rendered only when the user has a scope proposal or loading it failed. */
export function UserScopeProposalSection({ proposal, error, ...rest }: Props) {
  if (!proposal && !error) return null;

  return (
    <DetailSection title="Đề xuất phạm vi" icon={<FileClock className="h-4 w-4" />}>
      <div role="region" aria-label="Đề xuất phạm vi" className="space-y-2">
        {proposal ? (
          <ProposalBody proposal={proposal} {...rest} />
        ) : null}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      </div>
    </DetailSection>
  );
}
