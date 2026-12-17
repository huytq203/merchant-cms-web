"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button/Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog/Dialog";
import { Input } from "@/components/ui/input/Input";
import { DangerNotice } from "@/components/modal/ReasonConfirmModal";
import type { BankConfirmKind } from "../hooks/use-bank-confirm";
import { bankAccountTitle, maskBankNumber } from "../utils/bank-mapper";
import type { BankErrorView } from "../utils/bank-errors";
import type { BankAccount } from "../types";
import { BankFailureAlert } from "./BankFailureAlert";

type Props = {
  kind: BankConfirmKind | null;
  account: BankAccount | null;
  /** The Master's current default account, which "default" replaces; null when there is none or it is this one. */
  previousDefault?: BankAccount | null;
  isSubmitting: boolean;
  failure: BankErrorView | null;
  onConfirm: (reason: string | undefined) => void;
  onClose: () => void;
};

const copy = {
  delete: {
    title: "Xóa tài khoản ngân hàng",
    description: "Chỉ xóa được tài khoản chưa gán Sub-merchant và chưa phát sinh giao dịch.",
    action: "Xóa tài khoản",
  },
  default: {
    title: "Đặt làm tài khoản mặc định",
    // SRS danh sách TK mục 8 (srs.md dòng 4526) và 2.6.8 mục 7: mặc định chỉ quyết định TK tự gán cho Sub tạo mới.
    description: "Sub-merchant tạo mới sẽ tự được gán tài khoản này. Sub-merchant đang dùng tài khoản khác giữ nguyên tài khoản của mình.",
    action: "Đặt mặc định",
  },
} as const;

/** Bank, masked number and holder: the account the action applies to, never its id. */
export function BankAccountTarget({ account, label }: { account: Pick<BankAccount, "bankCode" | "accountNumber" | "accountName">; label?: string }) {
  return (
    <div className="rounded-xl border border-border bg-page px-3.5 py-3 text-sm">
      {label ? <p className="text-xs text-muted-foreground">{label}</p> : null}
      <p className="font-semibold tabular-nums text-foreground">{bankAccountTitle({ ...account, accountNumber: maskBankNumber(account.accountNumber) })}</p>
      <p className="text-xs text-muted-foreground">{account.accountName}</p>
    </div>
  );
}

/** SRS 2.6.8 mục 7 (srs.md dòng 4671): đặt mặc định tự tắt cờ ở tài khoản mặc định cũ, nên nêu tên cả hai. */
function Consequence({ kind, previousDefault }: { kind: BankConfirmKind; previousDefault?: BankAccount | null }) {
  if (kind === "delete") return <DangerNotice>Tài khoản bị xóa vĩnh viễn khỏi danh mục và không thể hoàn tác.</DangerNotice>;
  if (!previousDefault) return null;
  return <BankAccountTarget account={previousDefault} label="Tài khoản mặc định hiện tại, sẽ thôi là mặc định" />;
}

function ConfirmForm({ kind, account, previousDefault, isSubmitting, failure, onConfirm, onClose }: Props & { kind: BankConfirmKind; account: BankAccount }) {
  const [reason, setReason] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onConfirm(reason.trim() || undefined);
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <BankAccountTarget account={account} label={kind === "default" ? "Tài khoản sẽ là mặc định" : undefined} />
      <Consequence kind={kind} previousDefault={previousDefault} />
      <Input
        label="Lý do (không bắt buộc)"
        placeholder="Nhập lý do nếu có"
        maxLength={500}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <BankFailureAlert failure={failure} />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Hủy
        </Button>
        <Button type="submit" variant={kind === "delete" ? "danger" : "solid"} isLoading={isSubmitting}>
          {copy[kind].action}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function BankConfirmDialog(props: Props) {
  const { kind, account, onClose } = props;
  return (
    <Dialog open={kind !== null && account !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        {kind && account && (
          <>
            <DialogHeader>
              <DialogTitle>{copy[kind].title}</DialogTitle>
              <DialogDescription>{copy[kind].description}</DialogDescription>
            </DialogHeader>
            <ConfirmForm {...props} kind={kind} account={account} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
