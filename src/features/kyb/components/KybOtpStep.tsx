"use client";

import { Mail } from "lucide-react";
import { OtpEntry } from "@/components/form/OtpEntry";
import type { useKybFlow } from "../hooks/use-kyb-flow";

type Props = { flow: ReturnType<typeof useKybFlow> };

type Flow = ReturnType<typeof useKybFlow>;

/** What confirming the code leads to, repeated next to the code so the user does not have to remember the form. */
function outcomeOf(flow: Flow): { note: string; submitLabel: string } {
  if (!flow.verified) {
    return {
      note: "Sau khi xác nhận, hồ sơ chuyển sang Chờ duyệt KYB và chỉ xem được cho tới khi Flexpay duyệt.",
      submitLabel: "Gửi yêu cầu duyệt KYB",
    };
  }
  if (flow.willReverify) {
    return {
      note: "Sau khi xác nhận, hồ sơ về Chờ duyệt KYB và các tính năng ví tạm khóa cho tới khi Flexpay duyệt lại.",
      submitLabel: "Gửi yêu cầu duyệt lại KYB",
    };
  }
  return { note: "Thay đổi được áp dụng ngay, hồ sơ vẫn ở trạng thái đã xác thực.", submitLabel: "Xác nhận và lưu thay đổi" };
}

export function KybOtpStep({ flow }: Props) {
  const { challenge } = flow;
  if (!challenge) return null;
  const outcome = outcomeOf(flow);
  return (
    <div className="mx-auto grid w-full max-w-md justify-items-center gap-3 py-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
        <Mail className="size-7" aria-hidden />
      </span>
      <h3 className="text-lg font-semibold text-foreground">Xác thực OTP</h3>
      <p className="text-sm text-muted-foreground">
        {`Nhập mã 6 số đã gửi tới email ${challenge.maskedRecipient} để xác nhận thao tác.`}
      </p>
      <p className="text-sm font-medium text-foreground">{outcome.note}</p>
      <div className="w-full text-left">
        <OtpEntry
          key={challenge.otpSessionId}
          challenge={challenge}
          isSubmitting={flow.isSending}
          isResending={flow.isResending}
          failure={flow.otpFailure}
          notice={flow.notice}
          submitLabel={outcome.submitLabel}
          backLabel="Quay lại chỉnh sửa"
          align="center"
          onSubmit={(otp) => void flow.confirm(otp)}
          onResend={() => void flow.resend()}
          onBack={flow.backToForm}
        />
      </div>
    </div>
  );
}
