import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import type { SensitiveOtpChallenge } from "@/lib/schemas/sensitive-otp";
import type {
  PocketWithdrawalView,
  Withdrawal,
  WithdrawalCutoffPreview,
  WithdrawalMode,
  WithdrawalPocket,
} from "../schemas/withdrawal.schema";
import { describeWithdrawalError, readFieldErrors, withdrawalFailureKind } from "../utils/withdrawal-errors";
import {
  AUTOMATIC_SETTLEMENT_BLOCKER,
  customAmountError,
  parseCustomWithdrawalAmount,
  withdrawalBlocker,
} from "../utils/withdrawal-limits";
import { withdrawalQueries } from "../withdrawal-queries";
import {
  useCreateWithdrawal,
  useCreateWithdrawalsByCutoffDate,
  useWithdrawalCutoffOtpChallenge,
  useWithdrawalOtpChallenge,
} from "./use-withdrawal-mutations";
import {
  buildCutoffOtpBody,
  parseSingleWithdrawalFields,
  shouldReturnToFormOnFailure,
  statementFromBalance,
  statementFromPreview,
  todayIsoDate,
  type WithdrawalCreateStep,
  type WithdrawalFormErrors,
  type WithdrawalFormFields,
  type WithdrawalStatement,
  type WithdrawalSubChoice,
} from "./use-withdrawal-create-helpers";

export type {
  WithdrawalCreateStep,
  WithdrawalFormErrors,
  WithdrawalFormFields,
  WithdrawalStatement,
  WithdrawalSubChoice,
};

const BLANK: WithdrawalFormFields = { subMerchantId: "", reason: "" };

/**
 * Luồng 4 bước tạo lệnh rút tiền trên Merchant Portal:
 * Bước 1 (form): chọn Sub → chọn hình thức ("Rút theo số tiền" 1 nguồn hoặc "Rút đến ngày" tách 1–2 nguồn).
 * Bước 2 (confirm): xem lại thứ tự C2 (G → F → Q → B) và tick xác nhận riêng nếu thực nhận = 0.
 * Bước 3 (otp): xác thực 1 mã OTP (tạo 1 lệnh hoặc tạo atomic 1–2 lệnh).
 * Bước 4 (sent): hiển thị 1 hoặc 2 lệnh đã gửi.
 */
export function useWithdrawalCreateFlow(subChoices: readonly WithdrawalSubChoice[] = []) {
  const [step, setStep] = useState<WithdrawalCreateStep>("form");
  const [values, setValues] = useState<WithdrawalFormFields>({
    ...BLANK,
    subMerchantId: subChoices.length === 1 ? (subChoices[0]?.id ?? "") : "",
  });
  const [errors, setErrors] = useState<WithdrawalFormErrors>({});
  const [mode, setMode] = useState<WithdrawalMode>("BY_AMOUNT");
  const [cutoffDate, setCutoffDate] = useState<string>(todayIsoDate);
  const [pocket, setPocket] = useState<WithdrawalPocket | null>(null);
  // null = rút toàn bộ khả dụng của ngăn đang chọn (dùng số liệu pocketBalance); khác null = người dùng đang nhập số tiền tùy chọn.
  const [customAmountInput, setCustomAmountInput] = useState<string | null>(null);
  const [statement, setStatement] = useState<WithdrawalStatement | null>(null);
  const [cutoffStatement, setCutoffStatement] = useState<WithdrawalCutoffPreview | null>(null);
  const [zeroNetAsked, setZeroNetAsked] = useState(false);
  const [zeroNetAccepted, setZeroNetAccepted] = useState(false);
  const [challenge, setChallenge] = useState<SensitiveOtpChallenge | null>(null);
  const [otpFailure, setOtpFailure] = useState<string | null>(null);
  const [createdOrders, setCreatedOrders] = useState<Withdrawal[]>([]);

  const receivingAccount = useQuery(withdrawalQueries.receivingAccount(values.subMerchantId));
  const account = receivingAccount.data?.account ?? null;
  const accountId = account?.id;
  const overview = useQuery(withdrawalQueries.balance(values.subMerchantId, accountId ?? "", !receivingAccount.isPending));
  const pockets = overview.data?.pockets ?? {};
  const hasPockets = Object.keys(pockets).length > 0;
  const isCutoffMode = hasPockets && mode === "BY_CUTOFF_DATE";

  const pocketBalance = useQuery({
    ...withdrawalQueries.balance(values.subMerchantId, accountId ?? "", !receivingAccount.isPending, pocket ?? undefined),
    enabled: values.subMerchantId !== "" && !receivingAccount.isPending && hasPockets && !isCutoffMode && pocket !== null,
  });
  const balance = hasPockets && pocket ? pocketBalance : overview;

  const pocketAvailableAmount = pocket ? (pockets[pocket]?.withdrawableAmount ?? balance.data?.readyAmount ?? 0) : 0;
  const amountError =
    !isCutoffMode && hasPockets && pocket !== null && customAmountInput !== null
      ? customAmountError(customAmountInput, pocketAvailableAmount)
      : null;
  const parsedCustomAmount = customAmountInput !== null ? parseCustomWithdrawalAmount(customAmountInput) : null;
  const isCustomAmountActive =
    !isCutoffMode &&
    hasPockets &&
    pocket !== null &&
    customAmountInput !== null &&
    parsedCustomAmount !== null &&
    amountError === null &&
    parsedCustomAmount !== balance.data?.readyAmount;

  const amountPreview = useQuery(
    withdrawalQueries.preview(
      {
        subMerchantId: values.subMerchantId,
        withdrawalMode: "BY_AMOUNT",
        amount: parsedCustomAmount ?? undefined,
        pocket: pocket ?? undefined,
        bankAccountId: accountId,
      },
      isCustomAmountActive && !overview.data?.automaticSettlement,
    ),
  );

  const cutoffPreview = useQuery(
    withdrawalQueries.cutoffPreview(
      { subMerchantId: values.subMerchantId, cutoffDate, bankAccountId: accountId },
      values.subMerchantId !== "" &&
        !receivingAccount.isPending &&
        isCutoffMode &&
        !overview.data?.automaticSettlement,
    ),
  );

  const needsPocket = hasPockets && !isCutoffMode && pocket === null;
  const blocker = overview.data?.automaticSettlement
    ? AUTOMATIC_SETTLEMENT_BLOCKER
    : isCutoffMode || needsPocket
      ? null
      : withdrawalBlocker(balance.data);

  const requestOtp = useWithdrawalOtpChallenge();
  const requestCutoffOtp = useWithdrawalCutoffOtpChallenge();
  const creation = useCreateWithdrawal();
  const cutoffCreation = useCreateWithdrawalsByCutoffDate();

  const zeroNetRequired =
    Boolean(statement?.zeroNet) ||
    Boolean(cutoffStatement?.anyRequiresZeroPayoutConfirmation) ||
    zeroNetAsked;

  const resetReviewAndOtp = () => {
    setStatement(null);
    setCutoffStatement(null);
    setChallenge(null);
    setZeroNetAsked(false);
    setZeroNetAccepted(false);
    setOtpFailure(null);
    creation.reset();
    cutoffCreation.reset();
  };

  const resetForPocketChange = (next: WithdrawalPocket | null) => {
    setPocket(next);
    setCustomAmountInput(null);
    resetReviewAndOtp();
  };

  const choosePocket = (next: WithdrawalPocket) => {
    if (next === pocket) return;
    resetForPocketChange(next);
  };

  const changeMode = (next: WithdrawalMode) => {
    if (next === mode) return;
    setMode(next);
    setCustomAmountInput(null);
    resetReviewAndOtp();
  };

  const changeCutoffDate = (next: string) => {
    if (next === cutoffDate) return;
    setCutoffDate(next);
    resetReviewAndOtp();
  };

  const changeAmountInput = (next: string) => {
    setCustomAmountInput(next);
    resetReviewAndOtp();
  };

  const fillMaxAmount = () => {
    if (pocketAvailableAmount <= 0) return;
    setCustomAmountInput(null);
    resetReviewAndOtp();
  };

  const change = <K extends keyof WithdrawalFormFields>(field: K, value: WithdrawalFormFields[K]) => {
    if (field === "subMerchantId") resetForPocketChange(null);
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setOtpFailure(null);
    creation.reset();
    cutoffCreation.reset();
  };

  const enterConfirmStep = (nextSingle: WithdrawalStatement | null, nextCutoff: WithdrawalCutoffPreview | null) => {
    setStatement(nextSingle);
    setCutoffStatement(nextCutoff);
    setZeroNetAsked(false);
    setZeroNetAccepted(false);
    setOtpFailure(null);
    setErrors({});
    setStep("confirm");
  };

  const reviewCutoff = () => {
    if (!account || !cutoffPreview.data || overview.data?.automaticSettlement) return;
    if (cutoffPreview.data.orders.length === 0) return;
    enterConfirmStep(null, cutoffPreview.data);
  };

  const reviewSingle = () => {
    if (needsPocket || !account || blocker || amountError) return;
    const next = isCustomAmountActive
      ? amountPreview.data
        ? statementFromPreview(amountPreview.data, pocket)
        : null
      : balance.data
        ? statementFromBalance(balance.data, pocket, hasPockets)
        : null;
    if (!next) return;
    const parsed = parseSingleWithdrawalFields(values, accountId, next);
    if (!parsed.success) return;
    enterConfirmStep(next, null);
  };

  const review = (event: FormEvent) => {
    event.preventDefault();
    if (!values.subMerchantId) return setErrors({ subMerchantId: "Chọn Sub-merchant" });
    if (isCutoffMode) return reviewCutoff();
    reviewSingle();
  };

  const requestCurrentChallenge = async (): Promise<SensitiveOtpChallenge | null> => {
    if (cutoffStatement) {
      return requestCutoffOtp.mutateAsync(buildCutoffOtpBody(values.subMerchantId, accountId, cutoffStatement));
    }
    if (!statement) return null;
    return requestOtp.mutateAsync({
      subMerchantId: values.subMerchantId,
      ...(accountId ? { bankAccountId: accountId } : {}),
      ...(statement.pocket ? { pocket: statement.pocket } : {}),
      amount: statement.readyAmount,
    });
  };

  const sendCode = async () => {
    if ((!statement && !cutoffStatement) || (zeroNetRequired && !zeroNetAccepted)) return;
    setOtpFailure(null);
    try {
      const next = await requestCurrentChallenge();
      if (!next) return;
      setChallenge(next);
      setStep("otp");
    } catch (error) {
      setOtpFailure(describeWithdrawalError(error));
    }
  };

  const refetchStep1Data = async () => {
    await Promise.all([
      overview.refetch(),
      ...(hasPockets && !isCutoffMode && pocket ? [pocketBalance.refetch()] : []),
      ...(isCustomAmountActive ? [amountPreview.refetch()] : []),
      ...(isCutoffMode ? [cutoffPreview.refetch()] : []),
    ]);
  };

  const routeFailure = async (error: unknown) => {
    setOtpFailure(describeWithdrawalError(error));
    const kind = withdrawalFailureKind(error);
    if (kind === "zeroNet") {
      setZeroNetAsked(true);
      setZeroNetAccepted(false);
      setStep("confirm");
    } else if (shouldReturnToFormOnFailure(kind)) {
      setStep("form");
      await refetchStep1Data();
    } else if (kind === "bankAccountRequired" || kind === "accountLocked") {
      setStep("form");
      await Promise.all([receivingAccount.refetch(), refetchStep1Data()]);
    }
  };

  const confirm = async (otp: string) => {
    if (!challenge) return;
    const sensitiveOtp = { otpSessionId: challenge.otpSessionId, otp };
    setOtpFailure(null);
    try {
      if (cutoffStatement) {
        const body = {
          ...buildCutoffOtpBody(values.subMerchantId, accountId, cutoffStatement),
          ...(values.reason.trim() ? { reason: values.reason.trim() } : {}),
        };
        const batch = await cutoffCreation.create(body, sensitiveOtp, zeroNetRequired && zeroNetAccepted);
        setCreatedOrders(batch.orders);
        setStep("sent");
        return;
      }
      if (!statement) return;
      const parsed = parseSingleWithdrawalFields(values, accountId, statement);
      if (!parsed.success) return;
      const order = await creation.create(parsed.data, sensitiveOtp, zeroNetRequired && zeroNetAccepted);
      setCreatedOrders([order]);
      setStep("sent");
    } catch (error) {
      await routeFailure(error);
    }
  };

  const resend = async () => {
    if (!statement && !cutoffStatement) return;
    setOtpFailure(null);
    try {
      const next = await requestCurrentChallenge();
      if (next) setChallenge(next);
    } catch (error) {
      setOtpFailure(describeWithdrawalError(error));
    }
  };

  const back = () => {
    creation.reset();
    cutoffCreation.reset();
    setOtpFailure(null);
    setStep(step === "otp" ? "confirm" : "form");
  };

  return {
    step,
    values,
    subChoices,
    errors: { ...readFieldErrors(creation.error ?? cutoffCreation.error), ...errors },
    mode,
    isCutoffMode,
    cutoffDate,
    changeMode,
    changeCutoffDate,
    receivingAccount,
    account,
    overview,
    balance,
    amountPreview,
    cutoffPreview,
    pocket,
    pockets: pockets as Partial<Record<WithdrawalPocket, PocketWithdrawalView>>,
    hasPockets,
    needsPocket,
    choosePocket,
    customAmountInput,
    pocketAvailableAmount,
    amountError,
    isCustomAmountActive,
    changeAmountInput,
    fillMaxAmount,
    blocker,
    statement,
    cutoffStatement,
    challenge,
    created: createdOrders[0] ?? null,
    createdOrders,
    otpFailure,
    zeroNetRequired,
    zeroNetAccepted,
    isSending: creation.isPending || cutoffCreation.isPending,
    isRequestingCode: requestOtp.isPending || requestCutoffOtp.isPending,
    change,
    acceptZeroNet: setZeroNetAccepted,
    review,
    sendCode,
    confirm,
    resend,
    back,
  };
}

export type WithdrawalCreateFlow = ReturnType<typeof useWithdrawalCreateFlow>;
