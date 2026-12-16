import { apiClient } from "@/lib/http/api-client";

interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export const accountApi = {
  changePassword: (data: ChangePasswordPayload) =>
    apiClient.post<void>("/v1/admin/auth/change-password", data),
};
