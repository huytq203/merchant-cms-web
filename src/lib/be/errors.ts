export type BeError = {
  /** HTTP status; 0 for network and timeout failures. */
  status: number;
  /** Backend error code name, or NETWORK | TIMEOUT | INVALID_RESPONSE | HTTP_<status>. */
  code: string;
  /** Safe to show to the user. */
  message: string;
  fieldErrors?: Record<string, string>;
  /**
   * true khi `message` là câu nghiệp vụ BE trả kèm lỗi 503 (xem {@link toBeError}), không phải câu chung của FE.
   * Route handler dùng cờ này để giữ nguyên câu và mã 503 thay vì thay bằng câu "thử lại sau" chung.
   */
  backendMessage?: true;
};

const SERVER_MESSAGE = "Hệ thống đang gặp sự cố, vui lòng thử lại sau";

/**
 * Tên mã lỗi BE của xung đột khóa lạc quan QT-11 (mã số 1006, HTTP 409). `toBeError` lấy tên này làm `code`; route
 * handler phải chuyển `code` về trình duyệt để form nhận diện đúng xung đột phiên bản, không đoán theo mọi 409.
 */
export const CONCURRENT_MODIFICATION_CODE = "CONCURRENT_MODIFICATION";

const STATUS_MESSAGES: Record<number, string> = {
  400: "Dữ liệu không hợp lệ",
  401: "Phiên đăng nhập đã hết hạn",
  403: "Bạn không có quyền thực hiện thao tác này",
  404: "Không tìm thấy dữ liệu",
  409: "Dữ liệu đã thay đổi, vui lòng tải lại",
  429: "Thao tác quá nhanh, vui lòng thử lại sau",
};

export const NETWORK_ERROR: BeError = {
  status: 0,
  code: "NETWORK",
  message: "Không kết nối được tới hệ thống, vui lòng thử lại",
};

export const TIMEOUT_ERROR: BeError = {
  status: 0,
  code: "TIMEOUT",
  message: "Hệ thống phản hồi quá lâu, vui lòng thử lại",
};

export function invalidResponseError(status: number): BeError {
  return { status, code: "INVALID_RESPONSE", message: SERVER_MESSAGE };
}

export function classifyFetchError(error: unknown): BeError {
  const timedOut = error instanceof DOMException && error.name === "TimeoutError";
  return timedOut ? TIMEOUT_ERROR : NETWORK_ERROR;
}

const CODE_PATTERN = /^[A-Z][A-Z0-9_]+$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

function readString(record: Record<string, unknown> | null, key: string): string | undefined {
  const value = record?.[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readFieldErrors(record: Record<string, unknown> | null): Record<string, string> | undefined {
  const details = asRecord(record?.["details"]);
  if (!details) return undefined;
  const entries = Object.entries(details).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/**
 * Lỗi chặn 503 có câu riêng của BE (chốt 20/11: FE hiện nguyên câu BE cho lỗi chặn, kể cả 503): chỉ nhận đúng phong bì
 * `RestApiResponse` lỗi nghiệp vụ, tức `message` là tên enum ErrorCode, `status` là mã số nghiệp vụ và `detail` là câu
 * tiếng Việt do BE soạn. 503 từ load balancer/Spring mặc định không có phong bì này nên vẫn bị che.
 */
function businessUnavailable(record: Record<string, unknown> | null): { code: string; message: string } | null {
  const code = readString(record, "message");
  const businessStatus = readString(record, "status");
  const detail = readString(record, "detail");
  if (!code || !CODE_PATTERN.test(code) || !businessStatus || !/^\d+$/.test(businessStatus) || !detail) return null;
  return { code: readString(record, "errorCode") ?? code, message: detail };
}

const GENERIC_MESSAGES: ReadonlySet<string> = new Set([
  ...Object.values(STATUS_MESSAGES),
  "Yêu cầu không thành công",
  SERVER_MESSAGE,
]);

/**
 * true khi `message` là câu FE tự điền theo HTTP status (BE không gửi `detail`/`message` riêng), để chỗ gọi muốn
 * chuyển nguyên câu BE biết lúc nào phải dùng câu dự phòng của mình thay cho câu chung.
 */
export function isGenericBeMessage(message: string): boolean {
  return GENERIC_MESSAGES.has(message);
}

export function toBeError(status: number, body: unknown): BeError {
  if (status === 503) {
    const business = businessUnavailable(asRecord(body));
    if (business) return { status, code: business.code, message: business.message, backendMessage: true };
  }
  // Các 5xx khác (500/502/504) không bao giờ lộ câu: thường là lỗi kỹ thuật, có thể chứa stack/URL nội bộ.
  if (status >= 500) {
    return { status, code: readString(asRecord(body), "errorCode") ?? `HTTP_${status}`, message: SERVER_MESSAGE };
  }
  const record = asRecord(body);
  const message = readString(record, "message");
  const messageIsCode = message !== undefined && CODE_PATTERN.test(message);
  const code = readString(record, "errorCode") ?? (messageIsCode ? message : `HTTP_${status}`);
  const text =
    readString(record, "detail") ??
    (messageIsCode ? undefined : message) ??
    STATUS_MESSAGES[status] ??
    "Yêu cầu không thành công";
  const fieldErrors = readFieldErrors(record);
  return fieldErrors ? { status, code, message: text, fieldErrors } : { status, code, message: text };
}

/** HTTP status a Route Handler should answer with for a backend failure; never a 2xx/3xx (e.g. INVALID_RESPONSE). */
export function toHttpStatus(error: BeError): number {
  return error.status < 400 || error.status >= 500 ? 502 : error.status;
}

/**
 * HTTP status for a failed BE *domain* call (not an auth call). Route handlers run only after the
 * guard validated the session against `/merchant/me`, so a BE 401 here means the BE chain refused
 * the call, not that the user's session expired. Answering 401 would make the browser client log
 * the user out, so it becomes 403.
 */
export function toDomainHttpStatus(error: BeError): number {
  return error.status === 401 ? 403 : toHttpStatus(error);
}

/** Message paired with {@link toDomainHttpStatus}: a BE 401 is shown as a permission problem, not an expired session. */
export function domainErrorMessage(error: BeError): string {
  return error.status === 401 ? STATUS_MESSAGES[403] ?? error.message : error.message;
}

export function merchantDomainErrorMessage(error: BeError): string {
  const message = domainErrorMessage(error);
  if (/cannot manage yourself/i.test(message)) return "Bạn không thể sửa chính mình";
  if (/cannot lock (the )?last (merchant )?administrator/i.test(message)) {
    return "Không thể khóa quản trị viên cuối cùng. Hãy gán quyền quản trị cho người khác trước.";
  }
  return message;
}
