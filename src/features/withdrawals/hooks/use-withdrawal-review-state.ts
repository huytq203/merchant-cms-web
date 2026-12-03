import { useState } from "react";
import type { SensitiveOtpChallenge } from "@/lib/schemas/sensitive-otp";
import type { Withdrawal, WithdrawalCutoffPreview } from "../schemas/withdrawal.schema";
import type { WithdrawalCreateStep, WithdrawalStatement } from "./use-withdrawal-create-helpers";
import { zeroNetFiguresKey } from "./withdrawal-review-guards";

/**
 * State từ bước 2 trở đi: bản chụp số liệu đã xem lại, xác nhận thực nhận = 0, phiên OTP, câu lỗi và lệnh đã tạo.
 * Tick "thực nhận = 0" gắn với khoá số liệu ({@link zeroNetFiguresKey}): số liệu đổi thì tick tự mất.
 */
export function useWithdrawalReviewState() {
  const [step, setStep] = useState<WithdrawalCreateStep>("form");
  const [statement, setStatement] = useState<WithdrawalStatement | null>(null);
  const [cutoffStatement, setCutoffStatement] = useState<WithdrawalCutoffPreview | null>(null);
  const [zeroNetAsked, setZeroNetAsked] = useState(false);
  const [zeroNetAcceptedFor, setZeroNetAcceptedFor] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<SensitiveOtpChallenge | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [createdOrders, setCreatedOrders] = useState<Withdrawal[]>([]);

  const figuresKey = zeroNetFiguresKey(statement, cutoffStatement);
  const zeroNetRequired =
    Boolean(statement?.zeroNet) || Boolean(cutoffStatement?.anyRequiresZeroPayoutConfirmation) || zeroNetAsked;
  const zeroNetAccepted = zeroNetAcceptedFor !== null && zeroNetAcceptedFor === figuresKey;

  /** BE trả 5760 (thực nhận = 0 chưa xác nhận): hỏi lại trên bước 2, bỏ tick cũ. */
  const askZeroNetAgain = () => {
    setZeroNetAsked(true);
    setZeroNetAcceptedFor(null);
  };

  const clearReview = () => {
    setStatement(null);
    setCutoffStatement(null);
    setChallenge(null);
    setZeroNetAsked(false);
    setZeroNetAcceptedFor(null);
    setFailure(null);
  };

  const enterConfirmStep = (single: WithdrawalStatement | null, cutoff: WithdrawalCutoffPreview | null) => {
    clearReview();
    setStatement(single);
    setCutoffStatement(cutoff);
    setStep("confirm");
  };

  return {
    step, setStep, statement, cutoffStatement, challenge, setChallenge, failure, setFailure, createdOrders, setCreatedOrders,
    zeroNetRequired, zeroNetAccepted, acceptZeroNet: (checked: boolean) => setZeroNetAcceptedFor(checked ? figuresKey : null),
    askZeroNetAgain, clearReview, enterConfirmStep,
  };
}

export type WithdrawalReviewState = ReturnType<typeof useWithdrawalReviewState>;
