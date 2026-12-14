import { expect, test } from "@playwright/test";

const token = "doctor-assistance-request-test-token";
const patient = { id: 101, full_name: "Patient A", email: "patient-a@example.test" };
const doctor = { id: 7, full_name: "Dr. Noor", role: "DOCTOR", status: "ACTIVE" };

const reply = (route, data, status = 200) => route.fulfill({
  status,
  json: { success: status < 400, data },
});

const submitted = (id, overrides) => ({
  id,
  patient_id: patient.id,
  doctor_id: doctor.id,
  ngo_id: null,
  request_type: "Food support",
  description: "Food supplies for the family.",
  status: "PENDING",
  submitted_at: "2026-11-12T09:00:00Z",
  patient_name: patient.full_name,
  ngo_name: null,
  ...overrides,
});

const requestList = (page) => page.getByRole("region", { name: "Requests for this patient" });

// `requests` is what the Doctor has submitted so far, for any patient.
async function openDoctorWorkspace(page, { requests = [], onList } = {}) {
  await page.addInitScript((value) => localStorage.setItem("hcms_access_token", value), token);
  await page.route("**/api/auth/me", (route) => reply(route, { user: doctor }));
  await page.route("**/api/doctor/dashboard", (route) => reply(route, {
    active_patients: 1,
    assigned_emergency_alerts: 0,
    submitted_assistance_requests: 0,
  }));
  await page.route("**/api/doctor/patients", (route) => reply(route, { patients: [patient] }));
  await page.route(`**/api/doctor/patients/${patient.id}/intake`, (route) => reply(route, { intake: null }));
  await page.route(`**/api/doctor/patients/${patient.id}/medical-notes`, (route) => reply(route, { medical_notes: [] }));
  await page.route(`**/api/doctor/patients/${patient.id}/diagnoses`, (route) => reply(route, { diagnoses: [] }));
  await page.route(`**/api/doctor/patients/${patient.id}/medical-record`, (route) => reply(route, {}, 404));
  await page.route(`**/api/doctor/patients/${patient.id}/treatment-plans`, (route) => reply(route, { treatment_plans: [] }));
  await page.route("**/api/doctor/assistance-requests", (route) => (onList
    ? onList(route)
    : reply(route, { assistance_requests: requests })));
  await page.route("**/api/doctor/assistance-requests/*/resources", (route) => reply(route, { resource_allocations: [] }));
  await page.goto("/doctor/patients");
  await openAssistanceTab(page);
}

// The patient file is split into tabs.
async function openAssistanceTab(page) {
  await page.getByRole("tab", { name: "Assistance request" }).click();
  await expect(page.locator("#doctor-assistance-request")).toBeVisible();
}

test("Doctor sees only the selected patient's requests under the form", async ({ page }) => {
  await openDoctorWorkspace(page, {
    requests: [
      submitted(51, { request_type: "Transport", status: "UNDER_REVIEW", ngo_id: 3, ngo_name: "Relief Society" }),
      submitted(50, { request_type: "Shelter", patient_id: 102, patient_name: "Patient B" }),
    ],
  });

  const list = requestList(page);
  await expect(list.getByRole("article")).toHaveCount(1);
  await expect(list.getByRole("article")).toContainText("Transport");
  await expect(list.getByRole("article")).toContainText("Under review");
  await expect(list.getByRole("article")).toContainText("Relief Society");
});

test("Doctor sees a loading state, then an empty state for a patient with no requests", async ({ page }) => {
  let finishLoading;
  const loading = new Promise((resolve) => { finishLoading = resolve; });
  await openDoctorWorkspace(page, {
    onList: async (route) => {
      await loading;
      return reply(route, { assistance_requests: [submitted(50, { patient_id: 102 })] });
    },
  });

  await expect(requestList(page).getByRole("status")).toHaveText("Loading your assistance requests...");
  finishLoading();
  await expect(requestList(page).getByRole("status")).toHaveText("You have not submitted any assistance requests for this patient yet.");
});

test("Doctor can still submit when the list of requests fails to load", async ({ page }) => {
  await openDoctorWorkspace(page, { onList: (route) => reply(route, {}, 503) });
  await page.route(`**/api/doctor/patients/${patient.id}/assistance-requests`, (route) => reply(route, { assistance_request: submitted(52) }, 201));

  await expect(requestList(page).getByRole("alert")).toContainText("Could not load your assistance requests.");
  await expect(requestList(page).getByRole("button", { name: "Try again" })).toBeVisible();

  const section = page.locator("#doctor-assistance-request");
  await section.getByLabel("Request type").fill("Food support");
  await section.getByLabel("Describe the assistance needed").fill("Food supplies for the family.");
  await section.getByRole("button", { name: "Submit assistance request" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The assistance request was submitted successfully." })).toBeVisible();
});

test("Doctor submits only approved assistance request fields and sees the request listed", async ({ page }) => {
  const requests = [];
  await openDoctorWorkspace(page, { requests });
  let submittedPayload;
  let allowCreate;
  let signalCreateStarted;
  const createStarted = new Promise((resolve) => { signalCreateStarted = resolve; });
  const createResponse = new Promise((resolve) => { allowCreate = resolve; });
  await page.route(`**/api/doctor/patients/${patient.id}/assistance-requests`, async (route) => {
    submittedPayload = route.request().postDataJSON();
    signalCreateStarted();
    await createResponse;
    const created = submitted(52, { request_type: "Medical supplies", description: "Wheelchair needed" });
    requests.unshift(created);
    await reply(route, { assistance_request: created }, 201);
  });

  const section = page.locator("#doctor-assistance-request");
  await section.getByLabel("Request type").fill("  Medical supplies  ");
  await section.getByLabel("Describe the assistance needed").fill("  Wheelchair needed  ");
  await section.getByRole("button", { name: "Submit assistance request" }).click();
  await createStarted;
  await expect(section.getByRole("button", { name: "Submitting..." })).toBeDisabled();
  allowCreate();

  await expect(page.getByRole("status").filter({ hasText: "The assistance request was submitted successfully." })).toBeVisible();
  const listed = requestList(page).getByRole("article");
  await expect(listed).toContainText("Wheelchair needed");
  await expect(listed).toContainText("Pending");
  expect(submittedPayload).toEqual({ request_type: "Medical supplies", description: "Wheelchair needed" });
  await expect(section.getByLabel("Request type")).toHaveValue("");

  await page.reload();
  await openAssistanceTab(page);
  await expect(requestList(page).getByRole("article")).toContainText("Wheelchair needed");
});

test("Doctor form validates required fields and limits request type to 100 characters", async ({ page }) => {
  await openDoctorWorkspace(page);
  const section = page.locator("#doctor-assistance-request");
  await section.getByRole("button", { name: "Submit assistance request" }).click();
  await expect(section.getByText("Enter a request type.")).toBeVisible();
  await expect(section.getByText("Describe the assistance needed.")).toBeVisible();

  await section.getByLabel("Request type").fill("x".repeat(101));
  await section.getByLabel("Describe the assistance needed").fill("Need help");
  await expect(section.getByLabel("Request type")).toHaveValue("x".repeat(100));
});

test("Doctor sees localized field feedback from Backend validation errors", async ({ page }) => {
  await openDoctorWorkspace(page);
  await page.route(`**/api/doctor/patients/${patient.id}/assistance-requests`, (route) => route.fulfill({
    status: 400,
    json: {
      success: false,
      message: "Validation failed",
      errors: {
        request_type: "request_type must not exceed 100 characters",
        description: "description must not be empty",
      },
    },
  }));
  const section = page.locator("#doctor-assistance-request");
  await section.getByLabel("Request type").fill("Supplies");
  await section.getByLabel("Describe the assistance needed").fill("A description");
  await section.getByRole("button", { name: "Submit assistance request" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Check the request fields and try again." })).toBeVisible();
  await expect(section.getByText("Request type must be 100 characters or fewer.")).toBeVisible();
  await expect(section.getByText("Describe the assistance needed.")).toBeVisible();
  await expect(section.getByLabel("Request type")).toHaveValue("Supplies");
});

for (const [name, status, message] of [
  ["inactive or missing assignment", 403, "You need an active assignment to this patient to submit a request."],
  ["missing intake conflict", 409, "A submitted patient health intake is required before requesting assistance."],
  ["server error", 500, "The server could not submit this request. Try again."],
]) {
  test(`Doctor sees recoverable feedback when request is rejected for ${name}`, async ({ page }) => {
    await openDoctorWorkspace(page);
    await page.route(`**/api/doctor/patients/${patient.id}/assistance-requests`, (route) => reply(route, {}, status));
    const section = page.locator("#doctor-assistance-request");
    await section.getByLabel("Request type").fill("Medical supplies");
    await section.getByLabel("Describe the assistance needed").fill("Wheelchair needed");
    await section.getByRole("button", { name: "Submit assistance request" }).click();
    if (status === 403) {
      await expect(page.getByRole("alert")).toContainText("no longer have access");
      await expect(section).toHaveCount(0);
    } else {
      await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
      await expect(section.getByLabel("Request type")).toHaveValue("Medical supplies");
    }
  });
}

test("Doctor sees a safe not-found error when the patient record is missing", async ({ page }) => {
  await openDoctorWorkspace(page);
  await page.route(`**/api/doctor/patients/${patient.id}/assistance-requests`, (route) => reply(route, {}, 404));
  const section = page.locator("#doctor-assistance-request");
  await section.getByLabel("Request type").fill("Medical supplies");
  await section.getByLabel("Describe the assistance needed").fill("Wheelchair needed");
  await section.getByRole("button", { name: "Submit assistance request" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The patient or doctor profile could not be found." })).toBeVisible();
  await expect(section.getByLabel("Request type")).toHaveValue("Medical supplies");
});
