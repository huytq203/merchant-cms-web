"use client";

import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog/Dialog";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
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

/** Đủ cho danh mục TK của một Master (BE giới hạn trang 100), để tìm TK mặc định hiện tại. */
const ALL_ACCOUNTS = { page: 1, pageSize: 100 } as const;

/** Bấm Sửa mở hộp thoại ngay, kể cả khi bản mới nhất (kèm version) còn đang tải. */
function BankEditLoadingDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Cập nhật tài khoản ngân hàng</DialogTitle>
          <DialogDescription>Đang tải thông tin tài khoản.</DialogDescription>
        </DialogHeader>
        <div role="status" aria-label="Đang tải tài khoản" className="mt-4 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Every dialog of the page; the one that is open is chosen by `dialogs.active`. */
export function BankAccountDialogs({ dialogs }: Props) {
  const { active, target, close } = dialogs;
  const { closeDetail } = useDetailParam();
  const editing = active === "edit" && target !== null;
  const detail = useQuery({ ...bankAccountQueries.detail(target?.id ?? ""), enabled: editing });
  const accounts = useQuery({ ...bankAccountQueries.list(ALL_ACCOUNTS), enabled: active === "default" });
  const previousDefault = accounts.data?.rows.find((row) => row.isDefault && row.id !== target?.id) ?? null;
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
      {editing && detail.isPending && <BankEditLoadingDialog onClose={close} />}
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
        previousDefault={previousDefault}
        isSubmitting={confirm.isPending}
        failure={confirm.failure}
        onConfirm={(reason) => target && void confirm.confirm(active === "delete" ? "delete" : "default", target.id, reason)}
        onClose={closeConfirm}
      />
      <BankOtpDialog
        open={active === "delete" && confirm.challenge !== null}
        account={target}
        purpose="Xác nhận xoá vĩnh viễn tài khoản dưới đây."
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
