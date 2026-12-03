"use client";

import { useQuery } from "@tanstack/react-query";
import { DetailDeepLink } from "@/components/modal";
import { useDetailParam } from "@/hooks/use-detail-param";
import { bankAccountQueries } from "../bank-account-queries";
import { useBankConfirm } from "../hooks/use-bank-confirm";
import type { useBankAccountDialogs } from "../hooks/use-bank-account-dialogs";
import { BankAccountSaveFlow } from "./BankAccountSaveFlow";
import { BankConfirmDialog } from "./BankConfirmDialog";
import { BankDetailModal } from "./BankDetailModal";
import { BankLoadErrorDialog } from "./BankLoadErrorDialog";
import { BankOtpDialog } from "./BankOtpDialog";

type Props = { dialogs: ReturnType<typeof useBankAccountDialogs> };

/** Every dialog of the page; the one that is open is chosen by `dialogs.active`. */
export function BankAccountDialogs({ dialogs }: Props) {
  const { active, target, close } = dialogs;
  const { closeDetail } = useDetailParam();
  const editing = active === "edit" && target !== null;
  const detail = useQuery({ ...bankAccountQueries.detail(target?.id ?? ""), enabled: editing });
  const confirm = useBankConfirm(close);
  const closeConfirm = () => {
    confirm.clearFailure();
    close();
  };

  return (
    <>
      {active === "create" && (
        <BankAccountSaveFlow account={null} onSaved={() => close()} onClose={close} />
      )}
      {editing && detail.data && (
        <BankAccountSaveFlow
          key={detail.dataUpdatedAt}
          account={detail.data}
          onSaved={() => close()}
          onClose={close}
          onReload={() => void detail.refetch()}
        />
      )}
      {editing && detail.isError && (
        <BankLoadErrorDialog message={detail.error.message} onRetry={() => void detail.refetch()} onClose={close} />
      )}
      <BankDetailModal
        account={active === "detail" ? target : null}
        onClose={() => {
          close();
          closeDetail();
        }}
      />
      {/* `?detail=<id>` từ thông báo/push: tải tài khoản rồi mở hộp chi tiết ở trên. */}
      <DetailDeepLink query={bankAccountQueries.detail} onLoaded={(account) => dialogs.openFor("detail", account)} />
      <BankConfirmDialog
        kind={confirm.challenge === null && (active === "delete" || active === "default") ? active : null}
        account={target}
        isSubmitting={confirm.isPending}
        failure={confirm.failure}
        onConfirm={(reason) => target && void confirm.confirm(active === "delete" ? "delete" : "default", target.id, reason)}
        onClose={closeConfirm}
      />
      <BankOtpDialog
        open={active === "delete" && confirm.challenge !== null}
        challenge={confirm.challenge}
        isSubmitting={confirm.isSubmittingOtp}
        isResending={confirm.isResendingOtp}
        failure={confirm.failure}
        notice={confirm.notice}
        onSubmit={(otp) => void confirm.confirmOtp(otp)}
        onResend={() => void confirm.resendOtp()}
        onBack={confirm.backToConfirm}
      />
    </>
  );
}
