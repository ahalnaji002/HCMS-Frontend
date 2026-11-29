import api from "@/infrastructure/http/apiClient";

export async function listConversations() {
  return api.get("/api/messages/conversations");
}

export async function getConversationHistory(userId) {
  return api.get(`/api/messages/conversations/${userId}`);
}

export async function sendMessage(payload) {
  return api.post("/api/messages", payload);
}

// People the signed-in user may write to: a patient's active doctors, or a
// doctor's actively assigned patients, as { id (user id), full_name, role }.
export async function listMessageContacts(role) {
  if (role === "PATIENT") {
    const response = await api.get("/api/patient/doctor-assignments");
    const assignments = response.data?.data?.assignments ?? [];
    return {
      ...response,
      data: {
        ...response.data,
        data: {
          contacts: assignments
            .filter((assignment) => assignment.doctor_user_id)
            .map((assignment) => ({ id: assignment.doctor_user_id, full_name: assignment.doctor_name, role: "DOCTOR" })),
        },
      },
    };
  }

  if (role === "DOCTOR") {
    const response = await api.get("/api/doctor/patients");
    const patients = response.data?.data?.patients ?? [];
    return {
      ...response,
      data: {
        ...response.data,
        data: {
          contacts: patients
            .filter((patient) => patient.user_id)
            .map((patient) => ({ id: patient.user_id, full_name: patient.full_name, role: "PATIENT" })),
        },
      },
    };
  }

  return { data: { success: true, data: { contacts: [] } } };
}

export async function markMessageRead(messageId) {
  return api.patch(`/api/messages/${messageId}/read`, {});
}
