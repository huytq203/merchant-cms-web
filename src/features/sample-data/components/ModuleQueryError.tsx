"use client";

import { Button } from "@/components/ui/button/Button";
import { ApiError } from "@/lib/http/api-client";
import { isUnsupportedError } from "../utils/unsupported";

type Props = { error: Error; onRetry: () => void };

/**
 * Only an `ApiError` carries a sentence the route handler already made safe (Vietnamese, 5xx masked); anything else
 * (network `TypeError`, a schema parse failure) is technical text and gets a fixed sentence.
 */
const LOAD_FAILED_MESSAGE = "Không tải được dữ liệu, vui lòng thử lại";
const describeLoadError = (error: Error) => (error instanceof ApiError && error.message ? error.message : LOAD_FAILED_MESSAGE);

/** Error state of a module list: a calm notice when unsupported, otherwise the message with retry. */
export function ModuleQueryError({ error, onRetry }: Props) {
  if (isUnsupportedError(error)) {
    return (
      <div role="status" className="py-8 text-center">
        <p className="font-semibold">Chưa hỗ trợ</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Chức năng này chưa được kết nối với hệ thống. Vui lòng quay lại sau.
        </p>
      </div>
    );
  }
  return (
    <div role="alert" className="flex flex-col items-center gap-2 py-8 text-center">
      <p>{describeLoadError(error)}</p>
      <Button type="button" variant="ghost" onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}
