import { CONCURRENT_MODIFICATION_CODE } from "@/lib/be/errors";
import { ApiError } from "@/lib/http/api-client";

/**
 * Khóa lạc quan QT-11 (TB-7) dùng chung cho các form cập nhật của Portal.
 *
 * BE bắt buộc gửi lại `version` đã đọc: thiếu thì 400, lệch thì 409 mã 1006 (`CONCURRENT_MODIFICATION`). FE không được
 * tự điền 0 khi chưa có version: số 0 đoán bừa có thể trùng phiên bản thật của bản ghi chưa sửa lần nào và ghi đè thay
 * đổi mà người dùng chưa thấy. Vì vậy version được chốt lúc nạp/mở form và thiếu thì chặn Lưu.
 */

/** Câu chặn Lưu khi form chưa có version hợp lệ (chưa nạp xong hoặc BE không trả). */
export const VERSION_MISSING_MESSAGE = "Chưa tải được dữ liệu mới nhất, vui lòng tải lại";

/** Câu báo sau khi BE trả 1006 và form đã được nạp lại bằng bản mới nhất. */
export const VERSION_CONFLICT_MESSAGE = "Dữ liệu đã được người khác cập nhật, đã tải lại bản mới";

/** Version đọc được từ dữ liệu BE: số nguyên hữu hạn ≥ 0, còn lại coi như chưa có (undefined), không đoán 0. */
export function readLoadedVersion(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/**
 * Lỗi xung đột phiên bản QT-11. Nhận diện theo mã lỗi BE (1006 = `CONCURRENT_MODIFICATION`), không theo mọi 409:
 * nhiều 409 khác là lỗi nghiệp vụ (tên trùng, sai trạng thái…) và không được nạp lại form của người dùng.
 */
export function isVersionConflict(error: unknown): boolean {
  return error instanceof ApiError && error.code === CONCURRENT_MODIFICATION_CODE;
}

/** Version bắt buộc trước khi gửi PUT: thiếu thì chặn Lưu bằng câu tiếng Việt, không gửi request nào. */
export function requireLoadedVersion(value: unknown): number {
  const version = readLoadedVersion(value);
  if (version === undefined) throw new Error(VERSION_MISSING_MESSAGE);
  return version;
}

/**
 * Chạy thao tác Lưu; nếu BE báo xung đột phiên bản (1006) thì nạp lại bản mới nhất qua `reload` rồi báo người dùng.
 * Lỗi luôn được ném lại (dưới dạng câu tiếng Việt) để form giữ nguyên trạng thái mở và hiện câu báo:
 * - nạp lại được: "đã tải lại bản mới" — người dùng xem lại rồi bấm Lưu với version mới;
 * - nạp lại hỏng: "chưa tải được dữ liệu mới nhất" — không để form giữ version cũ mà tưởng đã cập nhật.
 * Các lỗi khác (kể cả 409 nghiệp vụ) đi nguyên vẹn.
 */
export async function reloadOnVersionConflict<T>(action: () => Promise<T>, reload: () => Promise<void>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (!isVersionConflict(error)) throw error;
    try {
      await reload();
    } catch (reloadError) {
      // Không nuốt im: ghi lại nguyên nhân cho người hỗ trợ, người dùng nhận câu hướng dẫn tải lại.
      console.warn("[qt-11] không nạp lại được dữ liệu sau xung đột phiên bản", reloadError);
      throw new Error(VERSION_MISSING_MESSAGE);
    }
    throw new Error(VERSION_CONFLICT_MESSAGE);
  }
}
