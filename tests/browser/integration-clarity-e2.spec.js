import { expect, test } from "@playwright/test";
import { expectSaveFollowsChanges } from "./support/saveButton";

// Pre-release E2 (integration audit, clarity): names on the admin emergency
// card (INT-04), the activity log page (INT-05), readable doctor pickers
// (INT-06), patient notifications on assignment (INT-07) and copy (INT-08).

const reply = (route, data, status = 200, message) => route.fulfill({
  status,
  json: { success: status < 400, ...(message ? { message } : {}), data },
});

const admin = { id: 1, full_name: "System Administrator", role: "ADMIN", status: "ACTIVE" };

const doctors = [
  { id: 7, full_name: "Dr. Khaled", specialization: "General Medicine", availability: "AVAILABLE", active_assignment_count: 3, capacity_limit: 2 },
  { id: 8, full_name: "Dr. Mona", specialization: "General Medicine", availability: "UNAVAILABLE", active_assignment_count: 1, capacity_limit: null },
];

async function signInAsAdmin(page, { alerts = [], logs = [] } = {}) {
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
  await page.addInitScript(() => localStorage.setItem("hcms_access_token", "e2-admin-token"));
  await page.route("**/api/auth/me", (route) => reply(route, { user: admin }));
  await page.route("**/api/admin/dashboard", (route) => reply(route, {
    total_patients: 2, total_doctors: 2, total_ngos: 1, pending_join_requests: 0, active_emergency_alerts: 1, pending_assistance_requests: 0,
  }));
  await page.route("**/api/admin/patient-intakes", (route) => reply(route, { intakes: [] }));
  await page.route("**/api/admin/active-doctors", (route) => reply(route, { doctors }));
  await page.route("**/api/admin/intake-correction-requests", (route) => reply(route, { requests: [] }));
  await page.route("**/api/admin/emergency-alerts", (route) => reply(route, { emergency_alerts: alerts }));
  await page.route("**/api/admin/activity-logs?**", (route) => logs(route));
}

test.describe("admin emergency card (INT-04, INT-06)", () => {
  test("names the patient, the visitor and the responsible doctor; the picker reads clearly", async ({ page }) => {
    await signInAsAdmin(page, {
      alerts: [
        { id: 12, status: "PENDING_ASSIGNMENT", phone: "0591111111", patient_name: "Salma", assigned_doctor_name: null, sent_at: "2026-11-29T09:00:00Z" },
        { id: 13, status: "PENDING_ASSIGNMENT", phone: "0592222222", patient_name: null, assigned_doctor_name: null, sent_at: "2026-11-29T08:00:00Z" },
        { id: 11, status: "ASSIGNED", phone: "0593333333", patient_name: "Heba", assigned_doctor_name: "Dr. Khaled", sent_at: "2026-11-28T08:00:00Z" },
      ],
    });

    await page.goto("/admin/emergency-alerts");
    const cards = page.locator("article");
    await expect(cards.nth(0).getByRole("heading", { name: "Salma" })).toBeVisible();
    await expect(cards.nth(1).getByRole("heading", { name: "Visitor (not registered)" })).toBeVisible();
    await expect(cards.nth(2)).toContainText("Responsible doctor: Dr. Khaled");

    const picker = cards.nth(0).getByRole("combobox", { name: "Emergency doctor" });
    // Over capacity is flagged; an unavailable doctor stays selectable for emergencies.
    await expect(picker.locator("option", { hasText: "Dr. Khaled — General Medicine · Available · 3 of 2 cases — over capacity" })).toHaveCount(1);
    const mona = picker.locator("option", { hasText: "Dr. Mona — General Medicine · Unavailable · 1 cases (no limit)" });
    await expect(mona).toHaveCount(1);
    await expect(mona).toBeEnabled();
    await expect(picker.locator("option", { hasText: ";" })).toHaveCount(0);
  });
});

test.describe("activity log (INT-05)", () => {
  test("lists who did what, filters by action, date and person, and pages", async ({ page, isMobile }) => {
    const requests = [];
    const entry = (id, overrides) => ({
      id, user_id: 1, user_name: "System Administrator", user_role: "ADMIN", action: "APPROVE_JOIN_REQUEST",
      entity_type: "JOIN_REQUEST", entity_id: "5", description: "", ip_address: "127.0.0.1", created_at: "2026-11-29T09:00:00Z", ...overrides,
    });
    await signInAsAdmin(page, {
      logs: (route) => {
        const url = new URL(route.request().url());
        requests.push(Object.fromEntries(url.searchParams));
        const page2 = url.searchParams.get("page") === "2";
        const items = url.searchParams.get("user_id") === "40"
          ? [entry(3, { user_id: 40, user_name: "Dr. Khaled", user_role: "DOCTOR", action: "CREATE_MEDICAL_RECORD", entity_type: "MEDICAL_RECORD", entity_id: "9" })]
          : page2
            ? [entry(4, { action: "UPDATE_SYSTEM_SETTING", entity_type: "SYSTEM_SETTING", entity_id: "2" })]
            : [
              entry(1),
              entry(2, { user_id: null, user_name: null, user_role: null, action: "LOGIN_FAILED", entity_type: null, entity_id: null }),
              entry(3, { user_id: 40, user_name: "Dr. Khaled", user_role: "DOCTOR", action: "CREATE_MEDICAL_RECORD", entity_type: "MEDICAL_RECORD", entity_id: "9" }),
            ];
        const total = url.searchParams.get("user_id") === "40" ? 1 : 4;
        return reply(route, { items, page: Number(url.searchParams.get("page")), limit: 20, total, total_pages: total > 1 ? 2 : 1 });
      },
    });

    await page.goto("/admin");
    if (!isMobile) {
      await page.getByRole("navigation").getByRole("link", { name: "Activity log" }).click();
    } else {
      await page.goto("/admin/activity-logs");
    }
    await expect(page.getByRole("heading", { level: 1, name: "Activity log" })).toBeVisible();

    const items = page.locator("main li").filter({ has: page.locator("time") });
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText("Approved a join request");
    await expect(items.nth(0)).toContainText("Join request #5");
    await expect(items.nth(0)).toContainText("System Administrator");
    await expect(items.nth(1)).toContainText("Email not registered in the system");
    await expect(items.nth(2)).toContainText("Created a medical record");
    await expect(page.getByRole("combobox", { name: "Activity type" }).locator('option[value="LOGOUT"]')).toHaveText("Signed out");

    await page.getByRole("button", { name: "Next" }).click();
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("Changed a system setting");
    await page.getByRole("button", { name: "Previous" }).click();

    await page.getByRole("combobox", { name: "Activity type" }).selectOption("CREATE_MEDICAL_RECORD");
    await page.getByLabel("From", { exact: true }).fill("2026-11-01");
    await page.getByLabel("To", { exact: true }).fill("2026-11-30");
    await expect.poll(() => requests.at(-1)).toMatchObject({
      action: "CREATE_MEDICAL_RECORD", date_from: "2026-11-01T00:00:00", date_to: "2026-11-30T23:59:59", page: "1",
    });

    await items.nth(2).getByRole("button", { name: "Only this person" }).click();
    await expect(page.getByText("Showing activity by Dr. Khaled")).toBeVisible();
    await expect.poll(() => requests.at(-1).user_id).toBe("40");
    await expect(items).toHaveCount(1);

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect.poll(() => requests.at(-1)).toEqual({ page: "1", limit: "20" });
  });

  test("an end date before the start date is explained and nothing is shown", async ({ page }) => {
    await signInAsAdmin(page, { logs: (route) => reply(route, { items: [], page: 1, limit: 20, total: 0, total_pages: 0 }) });
    await page.goto("/admin/activity-logs");
    await expect(page.getByText("No activity recorded yet.")).toBeVisible();
    await page.getByLabel("From", { exact: true }).fill("2026-11-20");
    await page.getByLabel("To", { exact: true }).fill("2026-11-10");
    await expect(page.getByText("The end date must not be before the start date.")).toBeVisible();
  });
});

test.describe("patient notifications and copy (INT-07, INT-08)", () => {
  async function signInAsPatient(page, notifications) {
    const patient = { id: 101, full_name: "Patient Salma", role: "PATIENT", status: "ACTIVE" };
    await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
    await page.addInitScript(() => localStorage.setItem("hcms_access_token", "e2-patient-token"));
    await page.route("**/api/auth/me", (route) => reply(route, { user: patient }));
    await page.route("**/api/patient/dashboard", (route) => reply(route, { active_treatment_plans: 0, pending_reminders: 0, active_emergency_alerts: 0, pending_assistance_requests: 0, unread_notifications: 0 }));
    await page.route("**/api/patient/intake", (route) => reply(route, { intake: null }));
    await page.route("**/api/profile", (route) => reply(route, { profile: { full_name: patient.full_name } }));
    await page.route("**/api/patient/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
    await page.route("**/api/patient/doctor-assignments", (route) => reply(route, { assignments: [] }));
    await page.route("**/api/notifications/unread-count", (route) => reply(route, { unread_count: notifications.length }));
    await page.route("**/api/notifications?**", (route) => reply(route, { notifications, page: 1, limit: 20, total: notifications.length, total_pages: 1 }));
    await page.route("**/api/notifications", (route) => reply(route, { notifications, page: 1, limit: 20, total: notifications.length, total_pages: 1 }));
  }

  const note = (id, event, reference_type, reference_id) => ({
    id, user_id: 101, title: "x", message: "x", type: reference_type, event, event_status: null,
    is_read: false, reference_type, reference_id, created_at: "2026-11-29T09:00:00Z", read_at: null,
  });

  test("assignment notifications read in Arabic with one term for emergencies", async ({ page }) => {
    await signInAsPatient(page, [
      note(1, "EMERGENCY_ALERT_DOCTOR_ASSIGNED", "EMERGENCY_ALERT", 12),
      note(2, "CARE_DOCTOR_ASSIGNED", "DOCTOR_PATIENT_ASSIGNMENT", 4),
    ]);
    await page.addInitScript(() => localStorage.setItem("hcms-language", "ar"));
    await page.goto("/patient/notifications");
    await expect(page.getByRole("heading", { name: "طبيب يتابع تنبيهك الطارئ" })).toBeVisible();
    await expect(page.getByText("تم تعيين طبيب لتنبيهك الطارئ رقم 12", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "تم تعيين طبيب لمتابعة حالتك" })).toBeVisible();
    await expect(page.getByText("بلاغ")).toHaveCount(0);
  });

  test("the overview does not tick zero treatment plans as done", async ({ page }) => {
    await signInAsPatient(page, []);
    await page.goto("/patient");
    await expect(page.getByText("No treatment plans yet")).toBeVisible();
    await expect(page.getByText("✓ Active treatment plans")).toHaveCount(0);
  });

  test("the health form asks for the details of a YES answer in plain words", async ({ page }) => {
    await signInAsPatient(page, []);
    await page.goto("/patient/health-information");
    await page.getByRole("combobox", { name: "Are you currently taking medication?" }).selectOption("YES");
    await expect(page.getByLabel("List the medicines you take")).toBeVisible();
  });
});

test("a doctor workload card can only be saved once something changed", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/admin/doctor-workload");
  const card = page.getByRole("article").filter({ hasText: "Dr. Khaled" });
  const save = card.getByRole("button", { name: "Save availability and capacity" });
  await expect(card.getByText("No changes to save yet.")).toBeVisible();
  await expectSaveFollowsChanges(save, card.getByLabel("Administrative capacity"), "2", "5");
  await card.getByLabel("Availability").selectOption("UNAVAILABLE");
  await expect(save).toBeEnabled();
  await card.getByLabel("Availability").selectOption("AVAILABLE");
  await expect(save).toBeDisabled();
});
