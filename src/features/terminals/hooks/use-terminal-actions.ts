import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/http/api-client";
import { reloadOnVersionConflict, requireLoadedVersion } from "@/lib/http/optimistic-lock";
import type { TerminalFormValues } from "../schemas";
import { terminalQueries } from "../terminal-queries";
import type { TerminalDialogs } from "./use-terminal-dialogs";
import { useLockTerminal, useSaveTerminal, useUnlockTerminal } from "./use-terminal-mutations";

/** Coordinates the terminal mutations with the open dialog; failures stay visible inside the dialog. */
export function useTerminalActions(dialogs: TerminalDialogs) {
  const editingId = dialogs.activeDialog === "edit" ? dialogs.target?.id : undefined;
  const save = useSaveTerminal(editingId);
  const lock = useLockTerminal();
  const unlock = useUnlockTerminal();
  const client = useQueryClient();
  /** Câu QT-11 của FE (chặn Lưu khi thiếu version, báo đã nạp lại sau 1006); lỗi BE khác vẫn đọc từ `save.error`. */
  const [versionNotice, setVersionNotice] = useState<string>();
  /** Tăng sau mỗi lần nạp lại vì xung đột 1006 để form dựng lại từ chi tiết mới (nội dung và version cùng lúc). */
  const [formRevision, setFormRevision] = useState(0);

  const reloadDetail = async () => {
    if (!editingId) return;
    await client.fetchQuery({ ...terminalQueries.detail(editingId), staleTime: 0 });
    setFormRevision((revision) => revision + 1);
  };

  /**
   * `loadedVersion` là version form đã chốt lúc mở (QT-11). Sửa mà thiếu thì chặn, không đoán 0; tạo mới không gửi.
   */
  const submitSave = async (values: TerminalFormValues, loadedVersion?: number) => {
    setVersionNotice(undefined);
    try {
      const payload = editingId ? { ...values, version: requireLoadedVersion(loadedVersion) } : values;
      await reloadOnVersionConflict(() => save.mutate(payload), reloadDetail);
      dialogs.close();
    } catch (error) {
      // Lỗi BE thường đã nằm ở save.error và form hiện nó. Câu QT-11 là Error của FE: hiện thay cho lỗi 409 gốc.
      if (error instanceof ApiError) return;
      save.reset();
      setVersionNotice(error instanceof Error ? error.message : undefined);
    }
  };

  const confirmLock = async (reason: string) => {
    if (!dialogs.target) return;
    try {
      await lock.mutate({ id: dialogs.target.id, reason });
      dialogs.close();
    } catch {
      // The dialog stays open and shows lock.error.
    }
  };

  const confirmUnlock = async (reason: string) => {
    if (!dialogs.target) return;
    try {
      await unlock.mutate({ id: dialogs.target.id, reason });
      dialogs.close();
    } catch {
      // The dialog stays open and shows unlock.error.
    }
  };

  const closeDialog = () => {
    setVersionNotice(undefined);
    save.reset();
    lock.reset();
    unlock.reset();
    dialogs.close();
  };

  return {
    save,
    lock,
    unlock,
    submitSave,
    confirmLock,
    confirmUnlock,
    closeDialog,
    formRevision,
    saveError: versionNotice ?? save.error?.message,
  };
}
