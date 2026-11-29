import { expect, test } from "@playwright/test";

// Pre-release E1 (integration audit): a doctor can open a new patient's file
// (INT-02), patient and doctor can start a conversation (INT-03), and the
// admin can hand assistance requests to an organization (INT-01).

const reply = (route, data, status = 200, message) => route.fulfill({
  status,
  json: { success: status < 400, ...(message ? { message } : {}), data },
});

test.describe("doctor patient file (INT-02)", () => {
  test("a patient without a medical record still opens, with the record form ready", async ({ page }) => {
    const doctor = { id: 20, full_name: "Dr. New File", role: "DOCTOR", status: "ACTIVE" };
    await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
    await page.addInitScript(() => localStorage.setItem("hcms_access_token", "e1-doctor-token"));
    await page.route("**/api/auth/me", (route) => reply(route, { user: doctor }));
    await page.route("**/api/doctor/dashboard", (route) => reply(route, { active_patients: 1, assigned_emergency_alerts: 0, submitted_assistance_requests: 0 }));
    await page.route("**/api/doctor/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
    await page.route("**/api/doctor/patients", (route) => reply(route, { patients: [{ id: 39, user_id: 90, full_name: "New Patient" }] }));
    await page.route("**/api/doctor/patients/39/intake", (route) => reply(route, { intake: { id: 9, status: "DOCTOR_ASSIGNED", current_problem: "Headache", symptoms: "Nausea", symptom_onset: "A week", chronic_conditions_answer: "NO", medications_answer: "NO", allergies_answer: "NO" } }));
    // What the backend answered before the fix: 404 for notes without a record.
    await page.route("**/api/doctor/patients/39/medical-notes", (route) => reply(route, undefined, 404, "Medical Record not found"));
    await page.route("**/api/doctor/patients/39/diagnoses", (route) => reply(route, { diagnoses: [] }));
    await page.route("**/api/doctor/patients/39/medical-record", (route) => reply(route, undefined, 404, "Medical Record not found"));
    await page.route("**/api/doctor/patients/39/treatment-plans", (route) => reply(route, { treatment_plans: [] }));

    await page.goto("/doctor/patients");
    await expect(page.getByRole("tab").first()).toBeVisible();
    await expect(page.getByText("Could not load the case details", { exact: false })).toHaveCount(0);
    await expect(page.getByText("Headache")).toBeVisible();
  });
});

test.describe("starting a conversation (INT-03)", () => {
  async function setup(page, role) {
    const user = role === "PATIENT"
      ? { id: 101, full_name: "Patient Samira", role, status: "ACTIVE" }
      : { id: 202, full_name: "Dr. Rami", role, status: "ACTIVE" };
    await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
    await page.addInitScript(() => localStorage.setItem("hcms_access_token", "e1-messaging-token"));
    await page.route("**/api/auth/me", (route) => reply(route, { user }));
    await page.route(`**/api/${role.toLowerCase()}/dashboard`, (route) => reply(route, {}));
    if (role === "PATIENT") {
      await page.route("**/api/patient/intake", (route) => reply(route, { intake: null }));
      await page.route("**/api/profile", (route) => reply(route, { profile: { full_name: user.full_name } }));
      await page.route("**/api/patient/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
      await page.route("**/api/patient/medical-record", (route) => reply(route, {}, 404));
      await page.route("**/api/patient/diagnoses", (route) => reply(route, { diagnoses: [] }));
      await page.route("**/api/patient/doctor-assignments", (route) => reply(route, { assignments: [
        { id: 1, status: "ACTIVE", doctor_id: 7, doctor_user_id: 303, doctor_name: "Dr. Noura", specialization: "General Medicine" },
      ] }));
    } else {
      await page.route("**/api/doctor/patients", (route) => reply(route, { patients: [{ id: 39, user_id: 404, full_name: "Patient Huda" }] }));
    }
    return user;
  }

  test("a patient writes the first message to her assigned doctor", async ({ page }) => {
    await setup(page, "PATIENT");
    let conversations = [];
    let sent;
    await page.route("**/api/messages/conversations", (route) => reply(route, { conversations }));
    await page.route("**/api/messages/conversations/303", (route) => reply(route, { messages: sent ? [sent] : [] }));
    await page.route("**/api/messages", async (route) => {
      const body = route.request().postDataJSON();
      sent = { id: 1, sender_id: 101, receiver_id: body.receiver_id, message_text: body.message_text, is_read: false, sent_at: "2026-11-29T10:00:00Z" };
      conversations = [{ participant: { id: 303, full_name: "Dr. Noura", role: "DOCTOR" }, last_message: sent }];
      await reply(route, { message: sent }, 201);
    });

    await page.goto("/patient/messages");
    await expect(page.getByText("No existing conversations are available yet.")).toBeVisible();
    await page.getByRole("heading", { name: "Start a conversation" }).waitFor();
    await page.getByRole("button", { name: /Dr\. Noura/ }).click();
    await expect(page.getByText("No messages yet. Write the first message below.")).toBeVisible();

    await page.getByLabel("Message", { exact: true }).fill("Hello doctor");
    await page.getByRole("button", { name: "Send message" }).click();

    await expect.poll(() => sent?.receiver_id).toBe(303);
    await expect(page.getByText("Hello doctor").last()).toBeVisible();
    // The contact moved from "Start a conversation" to the conversation list.
    await expect(page.getByRole("heading", { name: "Start a conversation" })).toHaveCount(0);
  });

  test("a doctor sees assigned patients without a conversation as contacts", async ({ page }) => {
    await setup(page, "DOCTOR");
    await page.route("**/api/messages/conversations", (route) => reply(route, { conversations: [] }));
    await page.goto("/doctor/messages");
    await expect(page.getByRole("heading", { name: "Start a conversation" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Patient Huda/ })).toBeVisible();
  });
});

test.describe("admin assistance requests (INT-01)", () => {
  const admin = { id: 1, full_name: "System Administrator", role: "ADMIN", status: "ACTIVE" };
  let requests;

  test.beforeEach(async ({ page }) => {
    requests = [
      { id: 11, status: "PENDING", ngo_id: null, request_type: "Food basket", description: "Low-salt food basket", submitted_at: "2026-11-28T09:00:00Z", patient_name: "Heba", doctor_name: "Dr. Khaled", ngo_name: null },
      { id: 12, status: "APPROVED", ngo_id: 3, request_type: "Wheelchair", description: "Temporary wheelchair", submitted_at: "2026-11-20T09:00:00Z", patient_name: "Omar", doctor_name: "Dr. Sara", ngo_name: "Hope Relief" },
    ];
    await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
    await page.addInitScript(() => localStorage.setItem("hcms_access_token", "e1-admin-token"));
    await page.route("**/api/auth/me", (route) => reply(route, { user: admin }));
    await page.route("**/api/admin/dashboard", (route) => reply(route, {
      total_patients: 2, total_doctors: 2, total_ngos: 1, pending_join_requests: 0, active_emergency_alerts: 0, pending_assistance_requests: 1,
    }));
    await page.route("**/api/admin/patient-intakes", (route) => reply(route, { intakes: [] }));
    await page.route("**/api/admin/active-doctors", (route) => reply(route, { doctors: [] }));
    await page.route("**/api/admin/intake-correction-requests", (route) => reply(route, { requests: [] }));
    await page.route("**/api/admin/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
    await page.route("**/api/admin/ngos?**", (route) => reply(route, { ngos: [{ id: 3, organization_name: "Hope Relief", open_requests: 2 }] }));
    await page.route("**/api/admin/assistance-requests", (route) => reply(route, { assistance_requests: requests }));
  });

  test("the overview links to the queue and the sidebar has the page", async ({ page, isMobile }) => {
    await page.goto("/admin");
    await page.locator('a[href="/admin/assistance-requests"]').filter({ hasText: "Assign" }).click();
    await expect(page).toHaveURL(/\/admin\/assistance-requests$/);
    await expect(page.getByRole("heading", { level: 1, name: "Assistance requests" })).toBeVisible();
    if (!isMobile) {
      await expect(page.getByRole("navigation").getByRole("link", { name: "Assistance requests" })).toBeVisible();
    }
  });

  test("shows requests waiting for an organization and assigns one", async ({ page }) => {
    let body;
    await page.route("**/api/admin/assistance-requests/11/assign", async (route) => {
      body = route.request().postDataJSON();
      requests = requests.map((item) => (item.id === 11 ? { ...item, ngo_id: 3, ngo_name: "Hope Relief" } : item));
      await reply(route, { assistance_request: requests[0] });
    });

    await page.goto("/admin/assistance-requests");
    const cards = page.locator("article");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Request #11");
    await expect(cards.first()).toContainText("Heba");
    await expect(cards.first()).toContainText("Dr. Khaled");
    await expect(cards.first()).toContainText("Not assigned yet");

    await cards.first().getByRole("combobox", { name: "Organization" }).selectOption("3");
    await cards.first().getByRole("button", { name: "Assign to organization" }).click();

    await expect.poll(() => body).toEqual({ ngo_id: 3 });
    await expect(page.getByText("The request was assigned. The organization can now see it.")).toBeVisible();
    await expect(page.getByText("No request is waiting for an organization.")).toBeVisible();

    await page.getByRole("combobox", { name: "Show" }).selectOption("ALL");
    await expect(page.locator("article")).toHaveCount(2);
    await expect(page.locator("article").first()).toContainText("Hope Relief");
  });

  test("a request taken meanwhile shows the server reason and refreshes", async ({ page }) => {
    await page.route("**/api/admin/assistance-requests/11/assign", (route) =>
      reply(route, undefined, 409, "Assistance Request is not available for assignment"));

    await page.goto("/admin/assistance-requests");
    await page.locator("article").first().getByRole("combobox", { name: "Organization" }).selectOption("3");
    await page.locator("article").first().getByRole("button", { name: "Assign to organization" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "This request already has an organization or is no longer pending." })).toBeVisible();
  });
});
