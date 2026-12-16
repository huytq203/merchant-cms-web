import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/http/api-client';
import { reloadOnVersionConflict, requireLoadedVersion } from '@/lib/http/optimistic-lock';
import { subMerchantQueries } from '../sub-merchant-queries';
import type { SubMerchantSubmitValues } from '../utils/sub-merchant-form-values';
import type { SubMerchantDialogs } from './use-sub-merchant-dialogs';
import {
  useLockSubMerchant,
  useSaveSubMerchant,
  useUnlockSubMerchant,
} from './use-sub-merchant-mutations';

/** Coordinates save/lock/unlock with the open dialog; server errors stay visible in the dialog. */
export function useSubMerchantActions(dialogs: SubMerchantDialogs) {
  const editingId = dialogs.activeDialog === 'edit' ? dialogs.target?.id : undefined;
  const save = useSaveSubMerchant(editingId);
  const lock = useLockSubMerchant();
  const unlock = useUnlockSubMerchant();
  const client = useQueryClient();
  /** Câu QT-11 của FE (chặn Lưu khi thiếu version, báo đã nạp lại sau 1006); lỗi BE khác vẫn đọc từ `save.error`. */
  const [versionNotice, setVersionNotice] = useState<string>();

  /** Sau xung đột 1006: đọc chi tiết mới nhất vào cache, form tự nạp lại nội dung và version từ bản đó. */
  const reloadDetail = async () => {
    if (!editingId) return;
    await client.fetchQuery({ ...subMerchantQueries.detail(editingId), staleTime: 0 });
  };

  const saveForm = async (values: SubMerchantSubmitValues) => {
    setVersionNotice(undefined);
    try {
      // Sửa bắt buộc có version đã chốt lúc nạp form (QT-11); tạo mới không gửi version.
      const version = editingId ? requireLoadedVersion(values.version) : undefined;
      const payload = { ...values, phone: values.phone ?? '', address: values.address ?? '', version };
      const saved = await reloadOnVersionConflict(() => save.mutateAsync(payload), reloadDetail);
      dialogs.close();
      toast.success('Lưu Sub-merchant thành công');
      if (saved.settlementBankAccountWarning) toast.warning(saved.settlementBankAccountWarning);
    } catch (error) {
      // Lỗi BE thường đã nằm ở save.error và form hiện nó. Câu QT-11 là Error của FE: hiện thay cho lỗi 409 gốc.
      if (error instanceof ApiError) return;
      save.reset();
      setVersionNotice(error instanceof Error ? error.message : undefined);
    }
  };

  const confirmLock = async (reason: string) => {
    if (!dialogs.target) return;
    const { id, name } = dialogs.target;
    try {
      await lock.mutateAsync({ id, reason });
      dialogs.close();
      // SRS srs.md dòng 9409.
      toast.success(`Đã khóa thành công Sub-Merchant ${name}`);
    } catch {
      // The server error stays visible in the dialog.
    }
  };

  const confirmUnlock = async (reason: string) => {
    if (!dialogs.target) return;
    const { id, name } = dialogs.target;
    try {
      await unlock.mutateAsync({ id, reason });
      dialogs.close();
      toast.success(`Đã mở khóa thành công Sub-Merchant ${name}`);
    } catch {
      // The server error stays visible in the dialog.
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
    saveForm,
    confirmLock,
    confirmUnlock,
    closeDialog,
    isSaving: save.isPending,
    saveError: versionNotice ?? save.error?.message,
    isLocking: lock.isPending,
    lockError: lock.error?.message,
    isUnlocking: unlock.isPending,
    unlockError: unlock.error?.message,
  };
}
