import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/http/api-client";
import {
  VERSION_CONFLICT_MESSAGE,
  VERSION_MISSING_MESSAGE,
  isVersionConflict,
  readLoadedVersion,
  reloadOnVersionConflict,
  requireLoadedVersion,
} from "../optimistic-lock";

describe("readLoadedVersion (QT-11)", () => {
  it("keeps a finite non-negative version, including 0", () => {
    expect(readLoadedVersion(0)).toBe(0);
    expect(readLoadedVersion(7)).toBe(7);
  });

  it("returns undefined when the version was not loaded instead of guessing 0", () => {
    expect(readLoadedVersion(undefined)).toBeUndefined();
    expect(readLoadedVersion(null)).toBeUndefined();
    expect(readLoadedVersion("3")).toBeUndefined();
    expect(readLoadedVersion(-1)).toBeUndefined();
    expect(readLoadedVersion(Number.NaN)).toBeUndefined();
    expect(readLoadedVersion(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(readLoadedVersion(1.5)).toBeUndefined();
  });
});

describe("isVersionConflict (QT-11, BE mã 1006)", () => {
  it("recognises the BE concurrent-modification code", () => {
    expect(isVersionConflict(new ApiError(409, "x", "CONCURRENT_MODIFICATION"))).toBe(true);
  });

  it("does not treat every 409 as a version conflict", () => {
    expect(isVersionConflict(new ApiError(409, "Tên Sub-merchant đã tồn tại", "SUB_MERCHANT_NAME_DUPLICATED"))).toBe(false);
    expect(isVersionConflict(new ApiError(409, "Dữ liệu đã thay đổi"))).toBe(false);
    expect(isVersionConflict(new Error("CONCURRENT_MODIFICATION"))).toBe(false);
    expect(isVersionConflict(undefined)).toBe(false);
  });
});

describe("messages", () => {
  it("are the Vietnamese sentences agreed for QT-11", () => {
    expect(VERSION_MISSING_MESSAGE).toBe("Chưa tải được dữ liệu mới nhất, vui lòng tải lại");
    expect(VERSION_CONFLICT_MESSAGE).toBe("Dữ liệu đã được người khác cập nhật, đã tải lại bản mới");
  });
});

describe("requireLoadedVersion", () => {
  it("returns the loaded version", () => {
    expect(requireLoadedVersion(0)).toBe(0);
  });

  it("blocks the save with the Vietnamese message when no version was loaded", () => {
    expect(() => requireLoadedVersion(undefined)).toThrow(VERSION_MISSING_MESSAGE);
  });
});

describe("reloadOnVersionConflict", () => {
  const conflict = new ApiError(409, "Dữ liệu đã được người khác thay đổi.", "CONCURRENT_MODIFICATION");

  it("returns the action result without reloading", async () => {
    const reload = vi.fn();
    await expect(reloadOnVersionConflict(async () => 5, reload)).resolves.toBe(5);
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads on a 1006 conflict and reports that the latest data was loaded", async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    await expect(reloadOnVersionConflict(() => Promise.reject(conflict), reload)).rejects.toThrow(VERSION_CONFLICT_MESSAGE);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("asks the user to reload when the reload itself fails", async () => {
    const reload = vi.fn().mockRejectedValue(new Error("network"));
    await expect(reloadOnVersionConflict(() => Promise.reject(conflict), reload)).rejects.toThrow(VERSION_MISSING_MESSAGE);
  });

  it("passes other errors through untouched, including other 409s", async () => {
    const reload = vi.fn();
    const duplicate = new ApiError(409, "Tên đã tồn tại", "SUB_MERCHANT_NAME_DUPLICATED");
    await expect(reloadOnVersionConflict(() => Promise.reject(duplicate), reload)).rejects.toBe(duplicate);
    expect(reload).not.toHaveBeenCalled();
  });
});
