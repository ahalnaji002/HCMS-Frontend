import { expect, test } from "@playwright/test";

// Header notification bell: unread badge kept current by polling, a panel with
// the latest notifications, opening one marks it read and goes to its page,
// and the bell and the notifications page keep each other current.

const reply = (route, data, status = 200) => route.fulfill({
  status,
  json: { success: status < 400, data },
});

const note = (id, overrides = {}) => ({
  id, user_id: 101, title: "x", message: "x", type: "EMERGENCY_ALERT", event: "EMERGENCY_ALERT_DOCTOR_ASSIGNED", event_status: null,
  is_read: false, reference_type: "EMERGENCY_ALERT", reference_id: 14, created_at: "2026-12-03T08:00:00Z", read_at: null, ...overrides,
});

async function signInAsPatient(page, server) {
  const patient = { id: 101, full_name: "Patient Heba", role: "PATIENT", status: "ACTIVE" };
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
  await page.addInitScript(() => localStorage.setItem("hcms_access_token", "bell-patient-token"));
  await page.route("**/api/auth/me", (route) => reply(route, { user: patient }));
  await page.route("**/api/patient/dashboard", (route) => reply(route, {
    active_treatment_plans: 0, pending_reminders: 0, active_emergency_alerts: 0, pending_assistance_requests: 0, unread_notifications: 0,
  }));
  await page.route("**/api/patient/intake", (route) => reply(route, { intake: null }));
  await page.route("**/api/profile", (route) => reply(route, { profile: { full_name: patient.full_name } }));
  await page.route("**/api/patient/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
  await page.route("**/api/patient/doctor-assignments", (route) => reply(route, { assignments: [] }));
  await page.route("**/api/notifications/unread-count", (route) => {
    server.countRequests += 1;
    return reply(route, { unread_count: server.items.filter((item) => !item.is_read).length });
  });
  const list = (route) => {
    server.listRequests.push(new URL(route.request().url()).search);
    return reply(route, { notifications: server.items, page: 1, limit: 20, total: server.items.length, total_pages: 1 });
  };
  await page.route("**/api/notifications?**", list);
  await page.route("**/api/notifications", list);
  await page.route("**/api/notifications/read-all", (route) => {
    server.items = server.items.map((item) => ({ ...item, is_read: true }));
    return reply(route, { updated_count: 1 });
  });
  await page.route(/\/api\/notifications\/\d+\/read$/, (route) => {
    const id = Number(route.request().url().match(/notifications\/(\d+)\/read/)[1]);
    server.items = server.items.map((item) => (item.id === id ? { ...item, is_read: true } : item));
    return reply(route, { notification: server.items.find((item) => item.id === id) });
  });
}

test("shows the unread count and the latest notifications in the reader's language", async ({ page }) => {
  const server = { items: [note(2), note(1, { event: "CARE_DOCTOR_ASSIGNED", reference_type: "DOCTOR_PATIENT_ASSIGNMENT", reference_id: 4, is_read: true })], countRequests: 0, listRequests: [] };
  await signInAsPatient(page, server);
  await page.goto("/patient");

  const bell = page.getByRole("button", { name: "Notifications, 1 unread" });
  await expect(bell).toBeVisible();
  await expect(page.getByTestId("notification-badge")).toHaveText("1");

  await bell.click();
  const panel = page.getByRole("region", { name: "Latest notifications" });
  await expect(panel.getByRole("button", { name: /A doctor is following your emergency alert/ })).toBeVisible();
  await expect(panel.getByRole("button", { name: /A doctor has been assigned to your care/ })).toBeVisible();
  expect(server.listRequests.at(-1)).toBe("?page=1&limit=5");

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();
});

test("opening a notification marks it read and goes to its page", async ({ page }) => {
  const server = { items: [note(2)], countRequests: 0, listRequests: [] };
  await signInAsPatient(page, server);
  await page.goto("/patient");

  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: /emergency alert/ }).click();

  // The link names the alert; this mock has no alerts, so it stays in the URL.
  await expect(page).toHaveURL(/\/patient\/emergency-alerts\?highlight=14$/);
  await expect(page.getByTestId("notification-badge")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
  expect(server.items[0].is_read).toBe(true);
});

test("mark all read from the panel clears the badge and updates the open notifications page", async ({ page }) => {
  const server = { items: [note(2), note(3, { reference_id: 15 })], countRequests: 0, listRequests: [] };
  await signInAsPatient(page, server);
  await page.goto("/patient/notifications");
  await expect(page.getByText("Unread: 2")).toBeVisible();

  await page.getByRole("button", { name: "Notifications, 2 unread" }).click();
  await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: "Mark all as read" }).click();

  await expect(page.getByTestId("notification-badge")).toHaveCount(0);
  await expect(page.getByText("Unread: 0")).toBeVisible();
});

test("marking read on the page updates the bell", async ({ page }) => {
  const server = { items: [note(2)], countRequests: 0, listRequests: [] };
  await signInAsPatient(page, server);
  await page.goto("/patient/notifications");
  await expect(page.getByTestId("notification-badge")).toHaveText("1");

  await page.getByRole("main").getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByTestId("notification-badge")).toHaveCount(0);
});

test("a new notification shows up without reloading the page", async ({ page }) => {
  await page.clock.install();
  const server = { items: [], countRequests: 0, listRequests: [] };
  await signInAsPatient(page, server);
  await page.goto("/patient");
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();

  // The admin assigns a doctor meanwhile.
  server.items = [note(5)];
  await page.clock.runFor(30000);
  await expect(page.getByTestId("notification-badge")).toHaveText("1");
  await expect(page.getByRole("button", { name: "Notifications, 1 unread" })).toBeVisible();
});

test("large counts are shortened on the badge", async ({ page }) => {
  const server = { items: Array.from({ length: 120 }, (_, index) => note(index + 1)), countRequests: 0, listRequests: [] };
  await signInAsPatient(page, server);
  await page.goto("/patient");
  await expect(page.getByTestId("notification-badge")).toHaveText("99+");
  await expect(page.getByRole("button", { name: "Notifications, 120 unread" })).toBeVisible();
});

test("the panel stays inside the screen in Arabic and English", async ({ page }) => {
  const server = { items: [note(2)], countRequests: 0, listRequests: [] };
  await signInAsPatient(page, server);
  await page.goto("/patient");
  for (const width of [375, 652, 900, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const language of ["ar", "en"]) {
      await page.evaluate((lang) => localStorage.setItem("hcms-language", lang), language);
      await page.goto("/patient");
      await page.getByRole("button", { name: /^(Notifications|الإشعارات)/ }).click();
      const box = await page.locator("#notification-panel").boundingBox();
      expect(box.x, `${language} ${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${language} ${width}`).toBeLessThanOrEqual(width);
    }
  }
});
