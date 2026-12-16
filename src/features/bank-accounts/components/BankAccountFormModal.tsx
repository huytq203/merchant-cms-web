"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSubMerchantOptions } from "@/features/sub-merchants/hooks/use-sub-merchant-options";
import { bankAccountQueries } from "../bank-account-queries";
import { movingSubIds, subAccountMap } from "../utils/bank-assignment";
import { Button } from "@/components/ui/button/Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog/Dialog";
import { bankAccountFormSchema } from "../schemas/bank-account-form.schema";
import { needsBankOtp } from "../utils/bank-mapper";
import type { BankErrorView } from "../utils/bank-errors";
import type { BankAccount, BankAccountFormValues } from "../types";
import { BankAccountFields } from "./BankAccountFields";
import { BankAccountTarget } from "./BankConfirmDialog";
import { BankFailureAlert } from "./BankFailureAlert";
import { BankMoveConfirm, MOVE_CONFIRM_REQUIRED } from "./BankMoveConfirm";

/** Đủ cho danh mục TK của một Master (BE giới hạn trang 100); dùng để biết Sub nào đang dùng TK nào. */
const ALL_ACCOUNTS = { page: 1, pageSize: 100 } as const;

type Props = {
  open: boolean;
  /** The account being edited; null when adding. */
  account: BankAccount | null;
  /** Values typed before the OTP step, restored when the user comes back. */
  draft: BankAccountFormValues | null;
  isSubmitting: boolean;
  failure: BankErrorView | null;
  onSubmit: (values: BankAccountFormValues) => void;
  onClose: () => void;
  onReload?: () => void;
};

const blank: BankAccountFormValues = {
  bankCode: "",
  accountNumber: "",
  accountName: "",
  branchName: "",
  isDefault: false,
  assignSubMerchantIds: [],
};

function initialValues(account: BankAccount | null, draft: BankAccountFormValues | null): BankAccountFormValues {
  if (draft) return draft;
  if (!account) return blank;
  return {
    bankCode: account.bankCode,
    accountNumber: account.accountNumber,
    accountName: account.accountName,
    branchName: account.branchName ?? "",
    assignSubMerchantIds: account.assignedSubMerchants.map((sub) => sub.id),
  };
}

/** The BE masks the number it returns, so an untouched number is not validated as if it had been typed. */
function issuesByField(values: BankAccountFormValues, account: BankAccount | null): Record<string, string> | null {
  const parsed = bankAccountFormSchema.safeParse(values);
  if (parsed.success) return null;
  const untouchedNumber = account !== null && values.accountNumber === account.accountNumber;
  const issues = parsed.error.issues.filter((issue) => !(untouchedNumber && issue.path[0] === "accountNumber"));
  return issues.length ? Object.fromEntries(issues.map((issue) => [String(issue.path[0]), issue.message])) : null;
}

/** SRS v2 (18/11): thay đổi áp dụng ngay sau OTP, không còn bước chờ Flexpay phê duyệt. */
const otpNotice = "Bạn sẽ nhận mã OTP qua email để xác nhận. Thay đổi được áp dụng ngay sau khi xác nhận.";
const branchOnlyNotice = "Chỉ thay đổi chi nhánh nên không cần xác thực OTP.";

export function BankAccountFormModal(props: Props) {
  const { open, account, draft, isSubmitting, failure, onSubmit, onClose, onReload } = props;
  const [values, setValues] = useState<BankAccountFormValues>(() => initialValues(account, draft));
  const [issues, setIssues] = useState<Record<string, string>>({});
  // Lỗi tên chủ TK do BE trả (5803/5804/5729) hiện ở ô Chủ tài khoản tới khi người dùng sửa ngân hàng, số TK hoặc tên.
  const [dismissedFailure, setDismissedFailure] = useState<BankErrorView | null>(null);
  const holderFailure = failure?.kind === "holderName" && failure !== dismissedFailure ? failure.message : "";
  // OTP khi thêm mới, đổi ngân hàng/số TK/chủ TK, hoặc đổi danh sách Sub (hợp đồng PUT v2).
  const needsOtp = !account || needsBankOtp(account, values);
  // Sub đang dùng TK khác sẽ bị chuyển khi lưu: liệt kê và bắt xác nhận trước (hợp đồng TK NH v2).
  const allAccounts = useQuery({ ...bankAccountQueries.list(ALL_ACCOUNTS), enabled: open });
  const subOptions = useSubMerchantOptions();
  const currentAccounts = useMemo(() => subAccountMap(allAccounts.data?.rows ?? [], account?.id), [allAccounts.data, account?.id]);
  const originalSubIds = useMemo(() => account?.assignedSubMerchants.map((sub) => sub.id) ?? [], [account]);
  const moving = movingSubIds(values.assignSubMerchantIds, currentAccounts, originalSubIds);
  const movingKey = moving.join(",");
  // Xác nhận gắn với đúng tập Sub sẽ chuyển: chọn thêm/bỏ Sub thì phải xác nhận lại.
  const [confirmedMoveKey, setConfirmedMoveKey] = useState<string | null>(null);
  const moveConfirmed = moving.length === 0 || confirmedMoveKey === movingKey;
  const subLabel = (id: string) => {
    const option = subOptions.data?.find((item) => item.id === id);
    return option ? `${option.code} - ${option.name}` : id;
  };

  const change = <K extends keyof BankAccountFormValues>(field: K, value: BankAccountFormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    setIssues((current) => ({ ...current, [field]: "" }));
    // Chỉ khi giá trị thật sự đổi: ô tên tự chuẩn hóa lúc rời ô (onBlur) không được xóa lỗi người dùng chưa sửa.
    const identityField = field === "accountName" || field === "accountNumber" || field === "bankCode";
    if (identityField && values[field] !== value) setDismissedFailure(failure);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = issuesByField(values, account) ?? {};
    if (!moveConfirmed) found.moveConfirm = MOVE_CONFIRM_REQUIRED;
    setIssues(found);
    if (Object.keys(found).length === 0) onSubmit(values);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{account ? "Cập nhật tài khoản ngân hàng" : "Thêm tài khoản ngân hàng"}</DialogTitle>
          <DialogDescription>
            Tài khoản dùng để nhận quyết toán và rút tiền. Chủ tài khoản phải trùng với pháp nhân đã xác thực KYB.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-4 space-y-4">
          {account ? <BankAccountTarget account={account} label="Tài khoản đang sửa" /> : null}
          <BankAccountFields
            values={values}
            issues={holderFailure && !issues.accountName ? { ...issues, accountName: holderFailure } : issues}
            mode={account ? "edit" : "create"}
            onChange={change}
            currentAccounts={currentAccounts}
            originalSubIds={originalSubIds}
            locked={account?.accountStatus === "LOCKED"}
          />
          <BankMoveConfirm
            movingIds={moving}
            currentAccounts={currentAccounts}
            subLabel={subLabel}
            confirmed={moveConfirmed}
            error={moveConfirmed ? undefined : issues.moveConfirm || undefined}
            onConfirm={(confirmed) => setConfirmedMoveKey(confirmed ? movingKey : null)}
          />
          <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
            {needsOtp ? otpNotice : branchOnlyNotice}
          </p>
          <BankFailureAlert failure={failure?.kind === "holderName" ? null : failure} onReload={onReload} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" variant="solid" isLoading={isSubmitting}>
              {account ? "Lưu thay đổi" : "Lưu tài khoản"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
