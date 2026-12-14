import api from "@/infrastructure/http/apiClient";

export async function login(credentials) {
  return api.post("/api/auth/login", credentials, {
    skipAuth: true,
  });
}

// Takes the token itself: the browser has already forgotten it, and a later
// login must not change which session is ended. skipAuth keeps a 401 here from
// being reported as an ended session.
export async function logout(token) {
  return api.post("/api/auth/logout", null, {
    skipAuth: true,
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getCurrentUser() {
  return api.get("/api/auth/me");
}

export async function registerPatient(patientData) {
  return api.post(
    "/api/auth/register/patient",
    patientData,
    {
      skipAuth: true,
    },
  );
}

export async function registerDoctor(doctorData) {
  return api.post("/api/auth/register/doctor", doctorData, {
    skipAuth: true,
  });

}

export async function registerNgo(ngoData) {
  return api.post("/api/auth/register/ngo", ngoData, {
    skipAuth: true,
  });

}
