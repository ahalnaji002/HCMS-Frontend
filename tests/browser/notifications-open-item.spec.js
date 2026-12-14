import { expect, test } from "@playwright/test";

// A notification opens the item it is about: list pages scroll to it, focus
// it and outline it for a moment, then drop "?highlight" from the URL. Every
// role now gets notifications (NGO, admin, doctor's new patient).

const reply = (route, data, status = 200) => route.fulfill({ status, json: { success: status < 400, data } });

const note = (id, event, reference_type, reference_id, overrides = {}) => ({
  id, user_id: 1, title: "x", message: "x", type: reference_type, event, event_status: null,
  is_read: false, reference_type, reference_id, created_at: "2026-12-03T08:00:00Z", read_at: null, ...overrides,
});

async function signIn(page, user, items) {
  const server = { items, reads: [] };
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
  await page.addInitScript(() => localStorage.setItem("hcms_access_token", "open-item-token"));
  await page.route("**/api/auth/me", (route) => reply(route, { user }));
  await page.route("**/api/notifications/unread-count", (route) => reply(route, { unread_count: server.items.filter((item) => !item.is_read).length }));
  const list = (route) => reply(route, { notifications: server.items, page: 1, limit: 20, total: server.items.length, total_pages: 1 });
  await page.route("**/api/notifications?**", list);
  await page.route("**/api/notifications", list);
  await page.route(/\/api\/notifications\/\d+\/read$/, (route) => {
    const id = Number(route.request().url().match(/notifications\/(\d+)\/read/)[1]);
    server.reads.push(id);
    server.items = server.items.map((item) => (item.id === id ? { ...item, is_read: true } : item));
    return reply(route, { notification: server.items.find((item) => item.id === id) });
  });
  return server;
}

const doctor = { id: 20, full_name: "Dr. Sara", role: "DOCTOR", status: "ACTIVE" };
const alerts = Array.from({ length: 8 }, (_, index) => ({
  id: 20 - index, status: "ASSIGNED", phone: `05900000${index}`, patient_name: `Patient ${20 - index}`, sent_at: "2026-12-03T08:00:00Z", assigned_at: "2026-12-03T08:01:00Z",
}));

async function doctorWithAlerts(page, items) {
  const server = await signIn(page, doctor, items);
  await page.route("**/api/doctor/dashboard", (route) => reply(route, { active_patients: 0, assigned_emergency_alerts: 8, submitted_assistance_requests: 0 }));
  await page.route("**/api/doctor/patients", (route) => reply(route, { patients: [] }));
  await page.route("**/api/doctor/emergency-alerts", (route) => reply(route, { emergency_alerts: alerts }));
  return server;
}

test("a doctor's emergency notification opens that alert, scrolled to, focused and outlined", async ({ page }) => {
  await page.clock.install();
  const server = await doctorWithAlerts(page, [note(1, "EMERGENCY_ALERT_ASSIGNED", "EMERGENCY_ALERT", 14)]);
  await page.goto("/doctor");

  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: /Emergency alert assigned to you/ }).click();

  const card = page.locator('[data-highlight-id="14"]');
  await expect(card).toHaveAttribute("data-highlighted", "true");
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  await expect(card).toContainText("Patient 14");
  // The link is cleaned so a reload does not repeat the outline.
  await expect(page).toHaveURL(/\/doctor\/emergency-alerts$/);
  expect(server.reads).toEqual([1]);

  await page.clock.runFor(3000);
  await expect(card).not.toHaveAttribute("data-highlighted", "true");
});

test("the notifications page has an Open button that goes to the item", async ({ page }) => {
  await doctorWithAlerts(page, [note(1, "EMERGENCY_ALERT_ASSIGNED", "EMERGENCY_ALERT", 17)]);
  await page.goto("/doctor/notifications");
  await page.getByRole("main").getByRole("button", { name: "Open" }).click();
  await expect(page.locator('[data-highlight-id="17"]')).toHaveAttribute("data-highlighted", "true");
  await expect(page).toHaveURL(/\/doctor\/emergency-alerts$/);
});

test("a link to an item that is not in the list leaves the page as it is", async ({ page }) => {
  await doctorWithAlerts(page, []);
  await page.goto("/doctor/emergency-alerts?highlight=999");
  await expect(page.locator('[data-highlight-id="20"]')).toBeVisible();
  await expect(page.locator("[data-highlighted]")).toHaveCount(0);
});

test("the doctor hears about a new patient", async ({ page }) => {
  await doctorWithAlerts(page, [note(1, "CARE_PATIENT_ASSIGNED", "DOCTOR_PATIENT_ASSIGNMENT", 4)]);
  await page.goto("/doctor");
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: /New patient assigned to you/ }).click();
  await expect(page).toHaveURL(/\/doctor\/patients$/);
});

test("the NGO hears about an assigned request and lands on its detail page", async ({ page }) => {
  const ngo = { id: 30, full_name: "Hope Relief", role: "NGO", status: "ACTIVE" };
  await signIn(page, ngo, [note(1, "ASSISTANCE_REQUEST_ASSIGNED_TO_NGO", "ASSISTANCE_REQUEST", 7)]);
  await page.route("**/api/ngo/dashboard", (route) => reply(route, { assigned_assistance_requests: 1, resource_allocations: 0 }));
  await page.route("**/api/ngo/assistance-requests", (route) => reply(route, { assistance_requests: [] }));
  await page.route("**/api/ngo/assistance-requests/7", (route) => reply(route, { assistance_request: { id: 7, status: "PENDING", request_type: "Food basket", description: "Low-salt", ngo_id: 3 } }));
  await page.route("**/api/ngo/assistance-requests/7/resources", (route) => reply(route, { resource_allocations: [] }));

  await page.goto("/ngo");
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  const panel = page.getByRole("region", { name: "Latest notifications" });
  await expect(panel).toContainText("The administration assigned assistance request #7 to your organization.");
  await panel.getByRole("button", { name: /New assistance request for your organization/ }).click();
  await expect(page).toHaveURL(/\/ngo\/assistance-requests\/7$/);
});

test.describe("admin notifications", () => {
  const admin = { id: 1, full_name: "System Administrator", role: "ADMIN", status: "ACTIVE" };
  const joinRequests = [
    { id: 101, request_type: "DOCTOR", status: "PENDING", created_at: "2026-12-03T08:00:00Z", user: { full_name: "Dr. Rami", email: "rami@example.test", phone: "0599000001", account_status: "INACTIVE" }, doctor: { specialization: "Cardiology", license_number: "DOC-101" } },
    { id: 102, request_type: "NGO", status: "PENDING", created_at: "2026-12-03T09:00:00Z", user: { full_name: "Hope Care", email: "hope@example.test", phone: "0599000002", account_status: "INACTIVE" }, ngo: { organization_name: "Hope Care", registration_number: "NGO-102", address: "Gaza", contact_phone: "0599000003" } },
  ];

  async function setup(page, items) {
    await signIn(page, admin, items);
    await page.route("**/api/admin/dashboard", (route) => reply(route, { total_patients: 1, total_doctors: 1, total_ngos: 1, pending_join_requests: 2, active_emergency_alerts: 0, pending_assistance_requests: 0 }));
    await page.route("**/api/admin/patient-intakes", (route) => reply(route, { intakes: [] }));
    await page.route("**/api/admin/active-doctors", (route) => reply(route, { doctors: [] }));
    await page.route("**/api/admin/intake-correction-requests", (route) => reply(route, { requests: [] }));
    await page.route("**/api/admin/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
    await page.route("**/api/admin/join-requests", (route) => reply(route, { join_requests: joinRequests }));
    await page.route("**/api/admin/join-requests/*", (route) => {
      const id = Number(new URL(route.request().url()).pathname.split("/").at(-1));
      return reply(route, { join_request: joinRequests.find((item) => item.id === id) });
    });
    await page.route("**/api/admin/ngos?**", (route) => reply(route, { ngos: [] }));
    await page.route("**/api/admin/assistance-requests", (route) => reply(route, { assistance_requests: [
      { id: 7, status: "PENDING", ngo_id: 3, ngo_name: "Hope Relief", request_type: "Food basket", description: "Already handed over", submitted_at: "2026-12-03T08:00:00Z", patient_name: "Heba", doctor_name: "Dr. Khaled" },
    ] }));
  }

  test("new work for the administration reads clearly in Arabic", async ({ page }) => {
    await setup(page, [
      note(4, "ADMIN_EMERGENCY_ALERT_CREATED", "EMERGENCY_ALERT", 15),
      note(3, "ADMIN_PATIENT_INTAKE_SUBMITTED", "PATIENT_INTAKE", 9),
      note(2, "ADMIN_JOIN_REQUEST_CREATED", "JOIN_REQUEST", 102),
      note(1, "ADMIN_ASSISTANCE_REQUEST_CREATED", "ASSISTANCE_REQUEST", 7),
    ]);
    await page.addInitScript(() => localStorage.setItem("hcms-language", "ar"));
    await page.goto("/admin");
    await page.getByRole("button", { name: "الإشعارات، 4 غير مقروءة" }).click();
    const panel = page.getByRole("region", { name: "آخر الإشعارات" });
    await expect(panel).toContainText("التنبيه الطارئ رقم 15 بانتظار تعيين طبيب.");
    await expect(panel).toContainText("نموذج صحي جديد");
    await expect(panel).toContainText("طلب الانضمام رقم 102 بانتظار المراجعة.");
    await expect(panel).toContainText("طلب المساعدة رقم 7 بانتظار تعيين مؤسسة.");
  });

  test("a join request notification opens that request's details", async ({ page }) => {
    await setup(page, [note(1, "ADMIN_JOIN_REQUEST_CREATED", "JOIN_REQUEST", 102)]);
    await page.goto("/admin");
    await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
    await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: /New join request/ }).click();
    await expect(page.locator('[data-highlight-id="102"]')).toHaveAttribute("data-highlighted", "true");
    await expect(page.getByText("NGO-102")).toBeVisible();
  });

  test("an assistance request that already has an organization is still shown", async ({ page }) => {
    await setup(page, []);
    await page.goto("/admin/assistance-requests?highlight=7");
    await expect(page.getByRole("combobox", { name: "Show" })).toHaveValue("ALL");
    await expect(page.locator('[data-highlight-id="7"]')).toHaveAttribute("data-highlighted", "true");
  });

  const outcomes = [
    note(3, "ADMIN_ASSISTANCE_REQUEST_STATUS_CHANGED", "ASSISTANCE_REQUEST", 7, { event_status: "APPROVED" }),
    note(2, "ADMIN_ASSISTANCE_REQUEST_STATUS_CHANGED", "ASSISTANCE_REQUEST", 8, { event_status: "REJECTED" }),
    note(1, "ADMIN_ASSISTANCE_REQUEST_STATUS_CHANGED", "ASSISTANCE_REQUEST", 9, { event_status: "COMPLETED" }),
  ];
  const outcomeText = [
    {
      language: "en", bell: "Notifications, 3 unread", panel: "Latest notifications", title: "Assistance request updated",
      messages: ["Assistance request #7 is now: Approved.", "Assistance request #8 is now: Rejected.", "Assistance request #9 is now: Completed."],
    },
    {
      language: "ar", bell: "الإشعارات، 3 غير مقروءة", panel: "آخر الإشعارات", title: "تحديث على طلب المساعدة",
      messages: ["حالة طلب المساعدة رقم 7 الآن: مقبول.", "حالة طلب المساعدة رقم 8 الآن: مرفوض.", "حالة طلب المساعدة رقم 9 الآن: مكتمل."],
    },
  ];

  for (const { language, bell, panel, title, messages } of outcomeText) {
    test(`assistance request outcomes read clearly in ${language}, in the bell and on the page`, async ({ page }) => {
      await setup(page, outcomes);
      await page.addInitScript((value) => localStorage.setItem("hcms-language", value), language);
      await page.goto("/admin/notifications");

      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { name: title })).toHaveCount(3);
      for (const message of messages) await expect(main).toContainText(message);

      await page.getByRole("button", { name: bell }).click();
      const latest = page.getByRole("region", { name: panel });
      await expect(latest).toContainText(title);
      for (const message of messages) await expect(latest).toContainText(message);
    });
  }

  const openOutcome = async (page) => {
    await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
    await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: /Assistance request updated/ }).click();
  };

  test("an assistance request outcome opens the request from the bell", async ({ page }) => {
    await setup(page, [outcomes[0]]);
    await page.goto("/admin");
    await openOutcome(page);
    await expect(page.locator('[data-highlight-id="7"]')).toHaveAttribute("data-highlighted", "true");
    await expect(page).toHaveURL(/\/admin\/assistance-requests$/);
  });

  test("an outcome opened while already on the requests page shows the current request", async ({ page }) => {
    await setup(page, [outcomes[0]]);
    let status = "PENDING";
    await page.route("**/api/admin/assistance-requests", (route) => reply(route, { assistance_requests: [
      { id: 7, status, ngo_id: 3, ngo_name: "Hope Relief", request_type: "Food basket", description: "Already handed over", submitted_at: "2026-12-03T08:00:00Z", patient_name: "Heba", doctor_name: "Dr. Khaled" },
    ] }));
    await page.goto("/admin/assistance-requests");
    const filter = page.getByRole("combobox", { name: "Show" });
    const card = page.locator('[data-highlight-id="7"]');
    await expect(page.getByText("No request is waiting for an organization.")).toBeVisible();

    status = "APPROVED";
    await openOutcome(page);

    await expect(filter).toHaveValue("ALL");
    await expect(card).toHaveAttribute("data-highlighted", "true");
    await expect(card).toContainText("Approved");
    await expect(page).toHaveURL(/\/admin\/assistance-requests$/);
    // Cleaning the link does not put the old filter back.
    await expect(filter).toHaveValue("ALL");
  });

  test("a request opened while the reload fails is highlighted after retrying", async ({ page }) => {
    await setup(page, [outcomes[0]]);
    let failing = false;
    await page.route("**/api/admin/assistance-requests", (route) => (failing ? reply(route, {}, 500) : reply(route, { assistance_requests: [
      { id: 7, status: "APPROVED", ngo_id: 3, ngo_name: "Hope Relief", request_type: "Food basket", description: "Already handed over", submitted_at: "2026-12-03T08:00:00Z", patient_name: "Heba", doctor_name: "Dr. Khaled" },
    ] })));
    await page.goto("/admin/assistance-requests");
    await expect(page.getByText("No request is waiting for an organization.")).toBeVisible();

    failing = true;
    await openOutcome(page);
    const retry = page.getByRole("main").getByRole("button", { name: "Retry" });
    await expect(retry).toBeVisible();

    failing = false;
    await retry.click();
    await expect(page.locator('[data-highlight-id="7"]')).toHaveAttribute("data-highlighted", "true");
    await expect(page).toHaveURL(/\/admin\/assistance-requests$/);
  });
});
