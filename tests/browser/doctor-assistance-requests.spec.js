import { expect, test } from "@playwright/test";

const doctor = { id: 7, full_name: "Dr. Noor", role: "DOCTOR", status: "ACTIVE" };
const patient = { id: 101, full_name: "Patient A" };

const request = (id, overrides) => ({
  id,
  patient_id: patient.id,
  doctor_id: doctor.id,
  ngo_id: 3,
  request_type: "Food support",
  description: "Food supplies for the family.",
  status: "PENDING",
  submitted_at: "2026-11-12T09:00:00Z",
  patient_name: patient.full_name,
  ngo_name: "Relief Society",
  ...overrides,
});

// The Doctor has no assigned patients here, so every assignment has ended as far
// as the workspace knows. The list must still show the requests.
const requests = [
  request(52, { ngo_id: null, ngo_name: null }),
  request(51, { request_type: "Transport", description: "Transport to a clinic.", status: "UNDER_REVIEW" }),
  request(50, { request_type: "Medical supplies", description: "Wheelchair needed.", status: "APPROVED", patient_id: 102, patient_name: "Former Patient" }),
  request(49, { request_type: "Shelter", description: "Temporary shelter.", status: "REJECTED" }),
  request(48, { request_type: "Winter clothes", description: "Clothing for winter.", status: "COMPLETED" }),
];

const wheelchair = {
  id: 9903,
  assistance_request_id: 50,
  resource_name: "Wheelchair",
  quantity: 2,
  delivery_date: "2026-11-21",
  notes: "Collect from the local clinic.",
};

const reply = (route, data, status = 200) => route.fulfill({
  status,
  json: { success: status < 400, data },
});

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
});

async function setupDoctor(page, { onList, onResources, notifications = [], path = "/doctor/assistance-requests" } = {}) {
  await page.addInitScript(() => localStorage.setItem("hcms_access_token", "doctor-assistance-requests-token"));
  await page.route("**/api/auth/me", (route) => reply(route, { user: doctor }));
  await page.route("**/api/doctor/dashboard", (route) => reply(route, {
    active_patients: 0, assigned_emergency_alerts: 0, submitted_assistance_requests: requests.length,
  }));
  await page.route("**/api/doctor/patients", (route) => reply(route, { patients: [] }));
  await page.route("**/api/notifications/unread-count", (route) => reply(route, { unread_count: notifications.length }));
  await page.route(/\/api\/notifications(\?.*)?$/, (route) => reply(route, { notifications, page: 1, limit: 20, total: notifications.length, total_pages: 1 }));
  await page.route(/\/api\/notifications\/\d+\/read$/, (route) => reply(route, { notification: { ...notifications[0], is_read: true } }));
  await page.route("**/api/doctor/assistance-requests", (route) => (onList
    ? onList(route)
    : reply(route, { assistance_requests: requests })));
  await page.route("**/api/doctor/assistance-requests/*/resources", (route) => {
    const requestId = Number(new URL(route.request().url()).pathname.split("/").at(-2));
    return onResources
      ? onResources(route, requestId)
      : reply(route, { resource_allocations: requestId === 50 ? [wheelchair] : [] });
  });
  await page.goto(path);
}

const requestCard = (page, id) => page.getByRole("article").filter({ has: page.getByRole("heading", { name: `#${id}` }) });

async function openSidebar(page) {
  const toggle = page.getByRole("button", { name: "Menu", exact: true });
  if (await toggle.isVisible()) await toggle.click();
}

test("Doctor follows the requests they submitted, including for a patient no longer assigned", async ({ page }) => {
  await setupDoctor(page);

  await expect(page.getByRole("heading", { level: 1, name: "Assistance requests" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(requests.length);

  for (const [id, status] of [[52, "Pending"], [51, "Under review"], [50, "Approved"], [49, "Rejected"], [48, "Completed"]]) {
    await expect(requestCard(page, id).getByText(status, { exact: true })).toBeVisible();
  }

  const approved = requestCard(page, 50);
  await expect(approved).toContainText("Medical supplies");
  await expect(approved).toContainText("Wheelchair needed.");
  await expect(approved).toContainText("Former Patient");
  await expect(approved).toContainText("Relief Society");
  await expect(approved).toContainText("12 Nov 2026");
  await expect(approved.getByText("Quantity: 2")).toBeVisible();
  await expect(approved.getByText("Collect from the local clinic.")).toBeVisible();

  const pending = requestCard(page, 52);
  await expect(pending).toContainText("Not assigned yet");
  await expect(pending).toContainText("No resources have been allocated to this request yet.");

  await openSidebar(page);
  await expect(page.getByRole("link", { name: "Assistance requests" })).toHaveAttribute("href", "/doctor/assistance-requests");
});

test("a doctor's assistance request notification opens that request, outlined", async ({ page }) => {
  await setupDoctor(page, {
    path: "/doctor",
    notifications: [{
      id: 1,
      title: "Assistance request updated",
      message: "Assistance request #48 is now completed.",
      is_read: false,
      event: "ASSISTANCE_REQUEST_STATUS_CHANGED",
      event_status: "COMPLETED",
      reference_type: "ASSISTANCE_REQUEST",
      reference_id: 48,
      created_at: "2026-11-13T09:00:00Z",
    }],
  });

  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: /Assistance request/ }).click();

  const item = page.locator('[data-highlight-id="48"]');
  await expect(item).toHaveAttribute("data-highlighted", "true");
  await expect(item).toBeFocused();
  await expect(item).toBeInViewport();
  await expect(item).toContainText("Winter clothes");
  await expect(page).toHaveURL(/\/doctor\/assistance-requests$/);
});

test("Doctor sees a loading state, then an empty state when nothing was submitted", async ({ page }) => {
  let finishLoading;
  const loading = new Promise((resolve) => { finishLoading = resolve; });
  await setupDoctor(page, {
    onList: async (route) => {
      await loading;
      return reply(route, { assistance_requests: [] });
    },
  });

  const main = page.getByRole("main");
  await expect(main.getByRole("status")).toHaveText("Loading your assistance requests...");
  finishLoading();
  await expect(main.getByRole("status")).toHaveText("You have not submitted any assistance requests yet.");
});

test("Doctor can retry after the list fails to load", async ({ page }) => {
  let failing = true;
  await setupDoctor(page, {
    onList: (route) => (failing
      ? reply(route, {}, 503)
      : reply(route, { assistance_requests: [requests[0]] })),
  });

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Could not load your assistance requests.");
  failing = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(requestCard(page, 52)).toBeVisible();
});

test("Doctor keeps the list when one request's resources fail to load", async ({ page }) => {
  await setupDoctor(page, {
    onResources: (route, requestId) => (requestId === 50
      ? reply(route, {}, 503)
      : reply(route, { resource_allocations: [] })),
  });

  await expect(page.getByRole("article")).toHaveCount(requests.length);
  await expect(requestCard(page, 50).getByRole("alert")).toContainText("Could not load the resources allocated to this request.");
  await expect(requestCard(page, 52).getByRole("alert")).toHaveCount(0);
});

test("Doctor who is refused access is told so", async ({ page }) => {
  await setupDoctor(page, { onList: (route) => reply(route, {}, 403) });

  await expect(page.getByRole("alert")).toContainText("You do not have permission to view these assistance requests.");
});

test("Doctor with an expired session is sent to sign in", async ({ page }) => {
  await setupDoctor(page, { onList: (route) => reply(route, {}, 401) });

  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("status")).toContainText("Your session has ended");
});

test("Doctor reads the page in Arabic", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("hcms-language", "ar"));
  await setupDoctor(page);

  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "طلبات المساعدة" })).toBeVisible();
  const statuses = [[52, "قيد الانتظار"], [51, "قيد المراجعة"], [50, "مقبول"], [49, "مرفوض"], [48, "مكتمل"]];
  for (const [id, status] of statuses) {
    await expect(page.locator(`[data-highlight-id="${id}"]`).getByText(status, { exact: true })).toBeVisible();
  }
  await expect(page.locator('[data-highlight-id="52"]')).toContainText("لم تُحدد بعد");
});
