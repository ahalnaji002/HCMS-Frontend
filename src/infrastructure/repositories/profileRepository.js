import api from "@/infrastructure/http/apiClient";

// Account operations that are the same for every role.
export async function changeOwnPassword(payload) {
  return api.patch("/api/profile/password", payload);
}
