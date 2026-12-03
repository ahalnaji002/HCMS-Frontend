import api from "@/infrastructure/http/apiClient";

export async function listNotifications(params) {
  return api.get("/api/notifications", params ? { params } : undefined);
}

export async function getUnreadNotificationCount() {
  return api.get("/api/notifications/unread-count");
}

export async function markNotificationRead(notificationId) {
  return api.patch(`/api/notifications/${notificationId}/read`, {});
}

export async function markAllNotificationsRead() {
  return api.patch("/api/notifications/read-all", {});
}
