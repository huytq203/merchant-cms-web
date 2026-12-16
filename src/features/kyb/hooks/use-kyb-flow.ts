"use client";

import { useState } from "react";
import { useForm, useWatch, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { readLoadedVersion, reloadOnVersionConflict, requireLoadedVersion } from "@/lib/http/optimistic-lock";
import { kybQueries } from "../kyb-queries";
import type { SensitiveOtp, SensitiveOtpChallenge } from "@/lib/schemas/sensitive-otp";
import { walletFormSchema } from "../schemas/enterprise-wallet.schema";
import type { EnterpriseWallet, StagingIds, WalletFormValues } from "../types";
import { hasIdentityChange, identityChanges } from "../utils/kyb-rekyb";
import { needsAuthorizationLetter, walletToFormValues } from "../utils/kyb-mapper";
import { useKybOtpChallenge, useRefreshProfile, useSaveWallet, useSubmitWallet } from "./use-kyb-mutations";
import { runGuarded } from "./run-guarded";
import { useKybStaging } from "./use-kyb-staging";

export type KybStep = "form" | "otp";

export const KYB_STEP_LABELS = ["Khai báo hồ sơ", "Xác thực OTP", "Gửi yêu cầu"] as const;

type Options = {
  merchantId: string;
  wallet: EnterpriseWallet;
  /** `sent`: the dossier went to review. `saved`: a verified dossier changed in a way that needs no review. */
  onSent: (outcome: "sent" | "saved") => void;
};

function useKybFormState(wallet: EnterpriseWallet) {
  const form = useForm<WalletFormValues>({
    resolver: zodResolver(walletFormSchema),
    defaultValues: walletToFormValues(wallet),
  });
  const [managerName, legalRepresentativeName] = useWatch({
    control: form.control,
    name: ["managerName", "legalRepresentativeName"],
  });
  const staging = useKybStaging(wallet, needsAuthorizationLetter({ managerName, legalRepresentativeName }));
  return { form, staging };
}

/**
 * Lưu Ví theo khóa lạc quan QT-11. Version chốt lúc mở form (một mount mỗi lượt sửa), không đọc từ `wallet` lúc Lưu vì
 * hồ sơ có thể được nạp lại ngầm (poll khi chờ duyệt) trong khi form vẫn giữ nội dung cũ. Lưu thành công thì version
 * BE trả về là version của lần Lưu sau; xung đột 1006 thì nạp lại form và version từ hồ sơ mới nhất.
 */
function useVersionedWalletSave(merchantId: string, wallet: EnterpriseWallet, form: UseFormReturn<WalletFormValues>) {
  const [loadedVersion, setLoadedVersion] = useState(() => readLoadedVersion(wallet.version));
  const client = useQueryClient();
  const save = useSaveWallet(wallet.id);

  const reloadLatest = async () => {
    const latest = (await client.fetchQuery({ ...kybQueries.profile(merchantId), staleTime: 0 })).enterpriseWallet;
    if (!latest) throw new Error("Hồ sơ không còn Ví doanh nghiệp");
    form.reset(walletToFormValues(latest));
    setLoadedVersion(readLoadedVersion(latest.version));
  };

  /** Thiếu version thì chặn (không gửi request), xung đột thì nạp lại; lỗi luôn ném lại cho form hiện câu báo. */
  const saveWithVersion = async (values: WalletFormValues, stagingIds: StagingIds, otp?: SensitiveOtp) => {
    const version = requireLoadedVersion(loadedVersion);
    const saved = await reloadOnVersionConflict(
      () => save.mutateAsync({ values, stagingIds, version, ...(otp ? { otp } : {}) }),
      reloadLatest,
    );
    setLoadedVersion(readLoadedVersion(saved.version));
  };

  return { isPending: save.isPending, saveWithVersion };
}

/**
 * Form, then email OTP, then send. A draft or refused dossier is saved first and the OTP confirms the
 * submit. A verified one is sent back to review by the save itself, so the OTP rides on that save.
 */
export function useKybFlow({ merchantId, wallet, onSent }: Options) {
  const verified = wallet.verificationStatus === "VERIFIED";
  const [step, setStep] = useState<KybStep>("form");
  const [challenge, setChallenge] = useState<SensitiveOtpChallenge | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [otpFailure, setOtpFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showGaps, setShowGaps] = useState(false);
  const { form, staging } = useKybFormState(wallet);
  const save = useVersionedWalletSave(merchantId, wallet, form);
  const submit = useSubmitWallet(wallet.id);
  const requestOtp = useKybOtpChallenge();
  const refresh = useRefreshProfile(merchantId);
  const values = useWatch({ control: form.control });
  const changes = identityChanges(wallet, {
    legalName: values.legalName ?? "",
    taxCode: values.taxCode ?? "",
    legalRepresentativeName: values.legalRepresentativeName ?? "",
  });

  const phoneChanged = (values.otpPhone ?? "").trim() !== (wallet.otpPhone ?? "");
  // Chỉ ba trường định danh đưa hồ sơ đã xác thực về Chờ duyệt (xem kyb-rekyb); đổi riêng SĐT cần OTP nhưng lưu ngay.
  const willReverify = verified && hasIdentityChange(changes);
  const needsOtp = !verified || willReverify || phoneChanged;

  const persist = async (current: WalletFormValues) => {
    await save.saveWithVersion(current, staging.stagingIds);
    staging.clearStaging();
  };

  const saveDraft = () => runGuarded(setServerError, async () => {
    await persist(form.getValues());
    await refresh();
    toast.success("Đã lưu nháp hồ sơ KYB");
  });

  const goToOtp = form.handleSubmit((current) => runGuarded(setServerError, async () => {
    setShowGaps(true);
    if (staging.missing.length > 0) return;
    if (!needsOtp) {
      await persist(current);
      toast.success("Đã lưu thay đổi hồ sơ KYB");
      onSent("saved");
      await refresh();
      return;
    }
    if (!verified) await persist(current);
    setChallenge(await requestOtp.mutateAsync());
    setStep("otp");
  }));

  const confirm = (otp: string) => runGuarded(setOtpFailure, async () => {
    if (!challenge) return;
    const answer = { otpSessionId: challenge.otpSessionId, otp };
    if (verified) {
      await save.saveWithVersion(form.getValues(), staging.stagingIds, answer);
    } else {
      await submit.mutateAsync(answer);
    }
    staging.clearStaging();
    if (verified && !willReverify) toast.success("Đã lưu thay đổi hồ sơ KYB");
    onSent(verified && !willReverify ? "saved" : "sent");
    await refresh();
  });

  const resend = () => runGuarded(setOtpFailure, async () => {
    setChallenge(await requestOtp.mutateAsync());
    setNotice("Đã gửi mã mới");
  });

  return {
    step,
    form,
    challenge,
    serverError,
    otpFailure,
    notice,
    verified,
    identityChanges: verified ? changes : null,
    needsOtp,
    willReverify,
    missing: showGaps ? staging.missing : [],
    setStaging: staging.setStaging,
    isSaving: save.isPending || requestOtp.isPending,
    isSending: save.isPending || submit.isPending,
    isResending: requestOtp.isPending,
    saveDraft,
    goToOtp,
    confirm,
    resend,
    backToForm: () => {
      setStep("form");
      setOtpFailure(null);
      setNotice(null);
    },
  };
}
