import { expect, test } from "@playwright/test";

const doctor = { id: 7, full_name: "Dr. Noor", role: "DOCTOR", status: "ACTIVE" };
const patients = [
  { id: 101, full_name: "Patient A", email: "patient-a@example.test" },
  { id: 102, full_name: "Patient B", email: "patient-b@example.test" },
];

const reply = (route, data, status = 200) => route.fulfill({ status, json: { success: status < 400, data } });

const medication = (id, name, planId) => ({
  id, treatment_plan_id: planId, medication_name: name, dosage: "500 mg", frequency: "Twice daily",
  duration: "10 days", instructions: null, created_at: "2026-12-01T08:00:00.000Z", updated_at: "2026-12-01T08:00:00.000Z",
});

const fullProgress = {
  summary: {
    treatment_plans: { total: 3, active: 1, completed: 1, cancelled: 1 },
    appointments: { total: 6, completed: 2, cancelled: 1, overdue: 1, upcoming: 2 },
    last_completed_appointment_date: "2026-12-05 10:30:00",
  },
  plans: [
    {
      id: 1, doctor_id: 7, title: "Knee rehabilitation", general_instructions: null, status: "ACTIVE",
      start_date: "2026-11-01", end_date: null,
      appointment_counts: { total: 4, completed: 1, cancelled: 0, overdue: 1, upcoming: 2 },
      medications: [medication(11, "Ibuprofen", 1)],
    },
    {
      id: 2, doctor_id: 9, title: "Back pain course", general_instructions: null, status: "COMPLETED",
      start_date: "2026-09-01", end_date: "2026-10-15",
      appointment_counts: { total: 2, completed: 1, cancelled: 1, overdue: 0, upcoming: 0 },
      medications: [medication(12, "Naproxen", 2)],
    },
    {
      id: 3, doctor_id: 7, title: "Old sprain plan", general_instructions: null, status: "CANCELLED",
      start_date: "2026-08-01", end_date: null,
      appointment_counts: { total: 0, completed: 0, cancelled: 0, overdue: 0, upcoming: 0 },
      medications: [],
    },
  ],
  current_medications: [{ ...medication(11, "Ibuprofen", 1), treatment_plan_title: "Knee rehabilitation" }],
  upcoming_appointments: [
    {
      id: 21, treatment_plan_id: 1, appointment_date: "2027-01-10 09:00:00", purpose: "Physio review", location: "Clinic 2",
      status: "SCHEDULED", notes: null, created_at: "2026-12-01T08:00:00.000Z", updated_at: "2026-12-01T08:00:00.000Z",
      treatment_plan_title: "Knee rehabilitation",
    },
    {
      id: 22, treatment_plan_id: 1, appointment_date: "2027-01-24 11:00:00", purpose: "X-ray follow-up", location: null,
      status: "SCHEDULED", notes: null, created_at: "2026-12-01T08:00:00.000Z", updated_at: "2026-12-01T08:00:00.000Z",
      treatment_plan_title: "Knee rehabilitation",
    },
  ],
  recent_medical_notes: [
    { id: 31, note: "Knee swelling reduced", created_at: "2026-12-06T09:00:00.000Z", updated_at: "2026-12-06T09:00:00.000Z" },
    { id: 32, note: "Started physio", created_at: "2026-11-20T09:00:00.000Z", updated_at: "2026-11-20T09:00:00.000Z" },
  ],
};

const emptyProgress = {
  summary: {
    treatment_plans: { total: 0, active: 0, completed: 0, cancelled: 0 },
    appointments: { total: 0, completed: 0, cancelled: 0, overdue: 0, upcoming: 0 },
    last_completed_appointment_date: null,
  },
  plans: [],
  current_medications: [],
  upcoming_appointments: [],
  recent_medical_notes: [],
};

let progressRequests;
let progressHandler;

test.beforeEach(async ({ page }) => {
  progressRequests = [];
  progressHandler = (route) => reply(route, { progress: fullProgress });
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
  await page.addInitScript(() => localStorage.setItem("hcms_access_token", "doctor-progress-token"));
  await page.route("**/api/auth/me", (route) => reply(route, { user: doctor }));
  await page.route("**/api/doctor/dashboard", (route) => reply(route, { active_patients: 2, assigned_emergency_alerts: 0, submitted_assistance_requests: 0 }));
  await page.route("**/api/doctor/patients", (route) => reply(route, { patients }));
  await page.route(/\/api\/doctor\/patients\/\d+\/intake$/, (route) => reply(route, { intake: { current_problem: "Back pain", symptoms: "Stiffness" } }));
  await page.route(/\/api\/doctor\/patients\/\d+\/medical-notes$/, (route) => reply(route, { medical_notes: [] }));
  await page.route(/\/api\/doctor\/patients\/\d+\/diagnoses$/, (route) => reply(route, { diagnoses: [] }));
  await page.route(/\/api\/doctor\/patients\/\d+\/treatment-plans$/, (route) => reply(route, { treatment_plans: [] }));
  await page.route(/\/api\/doctor\/patients\/\d+\/medical-record$/, (route) => reply(route, { medical_record: { id: 9, blood_type: "A+", allergies: "", chronic_diseases: "", medical_history: "", previous_surgeries: "" } }));
  await page.route(/\/api\/doctor\/patients\/(\d+)\/progress$/, (route) => {
    progressRequests.push(route.request().url());
    return progressHandler(route);
  });
});

async function openProgress(page) {
  await page.goto("/doctor/patients");
  await page.getByRole("tab", { name: "Progress" }).click();
}

test("Progress is a tab of the patient file", async ({ page }) => {
  await page.goto("/doctor/patients");
  const tabs = page.getByRole("tablist", { name: "Patient file" });
  await expect(tabs.getByRole("tab")).toHaveText(["Health report", "Medical record", "Diagnoses", "Notes", "Treatment plans", "Progress", "Assistance request"]);
});

test("the Progress tab summarises plans, appointments, medications and the doctor's notes", async ({ page }) => {
  await openProgress(page);
  const panel = page.getByRole("tabpanel", { name: "Progress" });

  await expect(panel.getByTestId("progress-plans-active")).toHaveText("1");
  await expect(panel.getByTestId("progress-plans-completed")).toHaveText("1");
  await expect(panel.getByTestId("progress-plans-cancelled")).toHaveText("1");
  await expect(panel.getByTestId("progress-appointments-completed")).toHaveText("2");
  await expect(panel.getByTestId("progress-appointments-cancelled")).toHaveText("1");
  await expect(panel.getByTestId("progress-appointments-overdue")).toHaveText("1");
  await expect(panel.getByTestId("progress-appointments-upcoming")).toHaveText("2");
  await expect(panel.getByText("5 Dec 2026, 10:30")).toBeVisible();

  const medications = panel.getByRole("region", { name: "Current medications" });
  await expect(medications).toContainText("Ibuprofen");
  await expect(medications).toContainText("500 mg");
  await expect(medications).toContainText("Knee rehabilitation");
  await expect(medications).not.toContainText("Naproxen");

  const upcoming = panel.getByRole("region", { name: "Upcoming appointments" });
  await expect(upcoming.getByRole("listitem")).toHaveCount(2);
  await expect(upcoming.getByRole("listitem").first()).toContainText("Physio review");
  await expect(upcoming.getByRole("listitem").first()).toContainText("10 Jan 2027, 9:00");
  await expect(upcoming.getByRole("listitem").first()).toContainText("Clinic 2");

  const plans = panel.getByRole("region", { name: "Treatment plan history" });
  await expect(plans.getByRole("listitem")).toHaveCount(3);
  await expect(plans).toContainText("Back pain course");
  await expect(plans).toContainText("Completed");
  await expect(plans).toContainText("Naproxen");

  const notes = panel.getByRole("region", { name: "My latest notes" });
  await expect(notes.getByRole("listitem")).toHaveText([/Knee swelling reduced/, /Started physio/]);
});

test("overdue is explained and nothing claims a missed visit or a taken medication", async ({ page }) => {
  await openProgress(page);
  const panel = page.getByRole("tabpanel", { name: "Progress" });
  await expect(panel.getByText("Overdue", { exact: true }).first()).toBeVisible();
  await expect(panel.getByText(/does not mean the patient did not attend/i)).toBeVisible();
  await expect(panel.getByText(/does not show whether medications were taken/i)).toBeVisible();
  const text = (await panel.innerText()).toLowerCase();
  for (const word of ["missed", "no-show", "adherence", "did not come"]) expect(text).not.toContain(word);
});

test("a new patient with no data gets a calm empty state, not an error", async ({ page }) => {
  progressHandler = (route) => reply(route, { progress: emptyProgress });
  await openProgress(page);
  const panel = page.getByRole("tabpanel", { name: "Progress" });
  await expect(panel.getByText("No progress to show yet")).toBeVisible();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(panel.getByRole("region", { name: "Current medications" })).toHaveCount(0);
});

test("a failed load can be retried", async ({ page }) => {
  let failing = true;
  progressHandler = (route) => (failing ? reply(route, { message: "boom" }, 500) : reply(route, { progress: fullProgress }));
  await openProgress(page);
  const panel = page.getByRole("tabpanel", { name: "Progress" });
  await expect(panel.getByRole("alert")).toContainText("Could not load the patient's progress");
  failing = false;
  await panel.getByRole("button", { name: "Try again" }).click();
  await expect(panel.getByTestId("progress-plans-active")).toHaveText("1");
});

test("an ended assignment closes the patient file with the access message", async ({ page }) => {
  progressHandler = (route) => reply(route, { message: "Forbidden" }, 403);
  await openProgress(page);
  await expect(page.getByText("You no longer have access to this patient's information.")).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Patient file" })).toHaveCount(0);
});

test("Progress is reloaded each time the tab is opened and per patient", async ({ page }) => {
  await openProgress(page);
  await expect(page.getByTestId("progress-plans-active")).toBeVisible();
  const firstOpen = progressRequests.length;
  expect(firstOpen).toBeGreaterThan(0);

  await page.getByRole("tab", { name: "Notes" }).click();
  await page.getByRole("tab", { name: "Progress" }).click();
  await expect(page.getByTestId("progress-plans-active")).toBeVisible();
  expect(progressRequests.length).toBeGreaterThan(firstOpen);

  await page.getByRole("button", { name: /Patient B/ }).click();
  await page.getByRole("tab", { name: "Progress" }).click();
  await expect(page.getByTestId("progress-plans-active")).toBeVisible();
  expect(progressRequests.at(-1)).toContain("/patients/102/progress");
});

test("Progress is translated into Arabic and keeps the layout", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("hcms-language", "ar"));
  await page.goto("/doctor/patients");
  await page.getByRole("tab", { name: "التقدّم" }).click();
  const panel = page.getByRole("tabpanel", { name: "التقدّم" });
  await expect(panel.getByText("متأخر", { exact: true }).first()).toBeVisible();
  await expect(panel.getByText("لا يعني أن المريض لم يحضر")).toBeVisible();
  await expect(panel.getByRole("region", { name: "الأدوية الحالية" })).toContainText("Ibuprofen");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("Progress fits the screen without sideways scrolling", async ({ page }) => {
  await openProgress(page);
  await expect(page.getByTestId("progress-plans-active")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
