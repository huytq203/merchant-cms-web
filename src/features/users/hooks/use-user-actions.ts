"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/http/api-client";
import { reloadOnVersionConflict, requireLoadedVersion } from "@/lib/http/optimistic-lock";
import { userQueries } from "../user-queries";
import type { MerchantUser, UserFormValues } from "../schemas/user.schema";
import { notifyPasswordReset } from "../utils/password-reset-feedback";
import { hasSameIds } from "../utils/user-mapper";
import {
  useAssignUserGroups,
  useCreateUser,
  useLockUser,
  useResetUserPassword,
  useUnlockUser,
  useUpdateUser,
} from "./use-user-mutations";
import { useScopeProposalActions } from "./use-scope-proposal-actions";

export type UserCommand = "lock" | "unlock" | "assign-groups";

type UserCommandInput =
  | { command: "lock"; reason: string }
  | { command: "assign-groups"; groupIds: string[] };

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Mã lỗi BE khi email đã thuộc User khác: `MerchantUserAdminServiceImpl.create` ném `DUPLICATE_FIELD_VALUE` (3006,
 * HTTP 400) kèm câu "Email đã được sử dụng bởi User khác.". Nhận theo mã, không theo HTTP status: 409 lúc tạo User còn là
 * nhiều lỗi khác (Merchant không gán được, phạm vi đã đổi…) và phải hiện ở vùng lỗi chung của form.
 */
const DUPLICATE_EMAIL_CODE = "DUPLICATE_FIELD_VALUE";

function isDuplicateEmail(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === DUPLICATE_EMAIL_CODE;
}

function partialFailureMessage(completed: string[], error: unknown): string {
  const reason = messageOf(error, "Không lưu được người dùng");
  if (completed.length === 0) return reason;
  return `Đã cập nhật ${completed.join(", ")} nhưng chưa hoàn tất các bước còn lại: ${reason}`;
}

type EditMutations = {
  update: ReturnType<typeof useUpdateUser>;
  assign: ReturnType<typeof useAssignUserGroups>;
};

async function runEditSteps(
  mutations: EditMutations,
  target: MerchantUser,
  values: UserFormValues,
  version: number,
): Promise<void> {
  const completed: string[] = [];
  try {
    await mutations.update.mutateAsync({
      id: target.id,
      values: { fullName: values.fullName, phone: values.phone, version },
    });
    completed.push("thông tin");
    if (!hasSameIds(values.groupIds, target.groups)) {
      await mutations.assign.mutateAsync({ id: target.id, groupIds: values.groupIds });
      completed.push("nhóm quyền");
    }
  } catch (error) {
    // Chưa bước nào xong thì ném nguyên lỗi BE (câu hiển thị như cũ) để bên gọi còn đọc được mã, vd. xung đột QT-11.
    if (completed.length === 0) throw error;
    throw new Error(partialFailureMessage(completed, error));
  }
}

/**
 * `onReloaded`: mở lại form sửa với bản User mới nhất sau xung đột phiên bản QT-11 (1006), để người dùng xem lại
 * thay đổi của người khác rồi Lưu với version mới.
 */
export function useUserSaveAction(
  onDone: () => void,
  assign: ReturnType<typeof useAssignUserGroups>,
  onReloaded: (latest: MerchantUser) => void,
) {
  const client = useQueryClient();
  const create = useCreateUser();
  const update = useUpdateUser();
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const clearErrors = () => {
    setEmailError(undefined);
    setError(undefined);
  };
  const reloadUser = async (id: string) => {
    const latest = await client.fetchQuery({ ...userQueries.detail(id), staleTime: 0 });
    void client.invalidateQueries({ queryKey: ["users", "list"] });
    onReloaded(latest);
  };
  const save = async (target: MerchantUser | null, values: UserFormValues) => {
    clearErrors();
    try {
      if (target) {
        // QT-11: `target` là bản User lúc mở form, nên version của nó là version đã chốt; thiếu thì chặn, không đoán 0.
        const version = requireLoadedVersion(target.version);
        await reloadOnVersionConflict(
          () => runEditSteps({ update, assign }, target, values, version),
          () => reloadUser(target.id),
        );
      } else {
        await create.mutateAsync(values);
      }
      onDone();
    } catch (failure) {
      if (!target && isDuplicateEmail(failure)) setEmailError(failure.message);
      else setError(messageOf(failure, "Không lưu được người dùng"));
    }
  };
  const isSaving = create.isPending || update.isPending || assign.isPending;
  return { save, isSaving, emailError, error, clearErrors };
}

export function useUserCommandActions(onDone: () => void) {
  const lock = useLockUser();
  const unlock = useUnlockUser();
  const resetPassword = useResetUserPassword();
  const assignGroups = useAssignUserGroups();
  const [error, setError] = useState<string>();
  const proposal = useScopeProposalActions(setError);
  const confirm = async (command: UserCommand, id: string, input?: UserCommandInput) => {
    setError(undefined);
    try {
      if (command === "lock" && input?.command === "lock") await lock.mutateAsync({ id, reason: input.reason });
      if (command === "unlock") await unlock.mutateAsync({ id });
      if (command === "assign-groups" && input?.command === "assign-groups") {
        await assignGroups.mutateAsync({ id, groupIds: input.groupIds });
      }
      onDone();
    } catch (failure) {
      setError(messageOf(failure, "Thao tác thất bại"));
    }
  };
  /**
   * Success closes the dialog and reports through a toast (green, or yellow when the mail failed).
   * A failure keeps the dialog open for a retry and adds a red toast with the BE message.
   */
  const requestPasswordReset = async (user: Pick<MerchantUser, "id" | "email">) => {
    setError(undefined);
    try {
      const result = await resetPassword.mutateAsync({ id: user.id });
      notifyPasswordReset(result, user.email);
      onDone();
    } catch (failure) {
      const message = messageOf(failure, "Không gửi được yêu cầu đặt lại mật khẩu");
      setError(message);
      toast.error(message);
    }
  };

  return {
    confirm,
    requestPasswordReset,
    error,
    clearError: () => {
      setError(undefined);
      resetPassword.reset();
    },
    pending: {
      lock: lock.isPending,
      unlock: unlock.isPending,
      resetPassword: resetPassword.isPending,
      assignGroups: assignGroups.isPending,
    },
    ...proposal,
    assignGroups,
  };
}

export function useUserActions(closeDialogs: () => void, reopenEdit: (user: MerchantUser) => void) {
  const commandAction = useUserCommandActions(closeDialogs);
  const saveAction = useUserSaveAction(closeDialogs, commandAction.assignGroups, reopenEdit);
  /** Feedback stays visible while a dialog fades out, so it is cleared when the next one opens. */
  const clearFeedback = () => {
    saveAction.clearErrors();
    commandAction.clearError();
  };
  return { saveAction, commandAction, clearFeedback, closeDialogs };
}
