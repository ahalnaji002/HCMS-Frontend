import api from "@/infrastructure/http/apiClient";

// Account operations that are the same for every role.
export async function getOwnProfile() {
  return api.get("/api/profile");
}

export async function updateOwnProfile(payload) {
  return api.patch("/api/profile", payload);
}

export async function changeOwnPassword(payload) {
  return api.patch("/api/profile/password", payload);
}
