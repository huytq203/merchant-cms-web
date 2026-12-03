"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { readLoadedVersion, reloadOnVersionConflict, requireLoadedVersion } from "@/lib/http/optimistic-lock";
import { kybQueries } from "../kyb-queries";
import { merchantFormSchema } from "../schemas/merchant-profile.schema";
import type { MerchantFormValues, MerchantProfile, MerchantStagingIds } from "../types";
import { merchantToFormValues } from "../utils/merchant-mapper";
import { runGuarded } from "./run-guarded";
import { useRefreshProfile, useSaveMerchant, useSubmitMerchant } from "./use-kyb-mutations";

type Options = { merchant: MerchantProfile };

export function useMerchantForm({ merchant }: Options) {
  const [stagingIds, setStagingIds] = useState<MerchantStagingIds>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<MerchantFormValues>({
    resolver: zodResolver(merchantFormSchema),
    defaultValues: merchantToFormValues(merchant),
  });
  // QT-11: version chốt lúc nạp form, không đọc lại từ `merchant` lúc bấm Lưu. Hồ sơ có thể được nạp lại ngầm (poll,
  // refetch) trong khi form vẫn giữ nội dung cũ; lấy version mới lúc đó sẽ ghi đè thay đổi người dùng chưa thấy.
  const [loadedVersion, setLoadedVersion] = useState(() => readLoadedVersion(merchant.version));
  const client = useQueryClient();
  const save = useSaveMerchant(merchant.id);
  const submit = useSubmitMerchant(merchant.id);
  const refresh = useRefreshProfile(merchant.id);

  /** Sau xung đột 1006: đọc bản mới nhất, nạp lại form và version để người dùng xem lại rồi Lưu tiếp. */
  const reloadLatest = async () => {
    const latest = await client.fetchQuery({ ...kybQueries.profile(merchant.id), staleTime: 0 });
    form.reset(merchantToFormValues(latest));
    setLoadedVersion(readLoadedVersion(latest.version));
  };

  const setStaging = (key: keyof MerchantStagingIds, ids: string[]) => {
    const next = key === "productImageStagingIds" ? ids : ids[0];
    setStagingIds((current) => ({ ...current, [key]: next }));
  };

  const persist = async (values: MerchantFormValues) => {
    const version = requireLoadedVersion(loadedVersion);
    const saved = await reloadOnVersionConflict(
      () => save.mutateAsync({ values, stagingIds, version }),
      reloadLatest,
    );
    // Bản vừa lưu là bản form đang hiển thị, nên version BE trả về là version cho lần Lưu kế tiếp.
    setLoadedVersion(readLoadedVersion(saved.version));
    // Staged files are attached once saved; later saves must not resend them.
    setStagingIds({});
  };

  const saveDraft = form.handleSubmit((values) => runGuarded(setServerError, async () => {
    await persist(values);
    await refresh();
    toast.success("Đã lưu nháp hồ sơ ĐVCNTT");
  }));

  const sendForApproval = form.handleSubmit((values) => runGuarded(setServerError, async () => {
    await persist(values);
    await submit.mutateAsync();
    toast.success("Đã gửi hồ sơ ĐVCNTT chờ duyệt");
    await refresh();
  }));

  return {
    form,
    serverError,
    isBusy: save.isPending || submit.isPending,
    setStaging,
    saveDraft,
    sendForApproval,
  };
}
