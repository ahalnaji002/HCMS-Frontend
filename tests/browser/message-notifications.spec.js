import { expect, test } from "@playwright/test";

// A new message reaches the receiver as a notification. Opening it goes
// straight to that conversation, and reading the messages updates the bell.

const reply = (route, data, status = 200) => route.fulfill({ status, json: { success: status < 400, data } });

const patient = { id: 101, full_name: "Patient Heba", role: "PATIENT", status: "ACTIVE" };
const doctorUser = { id: 303, full_name: "Dr. Sara", role: "DOCTOR" };
const otherDoctor = { id: 304, full_name: "Dr. Khaled", role: "DOCTOR" };

const messageNote = (id, senderId) => ({
  id, user_id: 101, title: "New message", message: "x", type: "CONVERSATION", event: "NEW_MESSAGE", event_status: null,
  is_read: false, reference_type: "CONVERSATION", reference_id: senderId, created_at: "2026-12-03T08:00:00Z", read_at: null,
});

const message = (id, senderId, text, isRead = false) => ({
  id, sender_id: senderId, receiver_id: 101, message_text: text, is_read: isRead, sent_at: "2026-12-03T08:00:00Z", read_at: null,
});

async function setup(page) {
  const server = {
    notifications: [messageNote(1, 303)],
    messages: { 303: [message(501, 303, "Please take the second dose tonight.")], 304: [message(601, 304, "See you Sunday.", true)] },
    historyRequests: [],
  };
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
  await page.addInitScript(() => localStorage.setItem("hcms_access_token", "message-note-token"));
  await page.route("**/api/auth/me", (route) => reply(route, { user: patient }));
  await page.route("**/api/patient/dashboard", (route) => reply(route, {
    active_treatment_plans: 0, pending_reminders: 0, active_emergency_alerts: 0, pending_assistance_requests: 0, unread_notifications: 0,
  }));
  await page.route("**/api/patient/intake", (route) => reply(route, { intake: null }));
  await page.route("**/api/profile", (route) => reply(route, { profile: { full_name: patient.full_name } }));
  await page.route("**/api/patient/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
  await page.route("**/api/patient/doctor-assignments", (route) => reply(route, { assignments: [] }));

  await page.route("**/api/notifications/unread-count", (route) => reply(route, { unread_count: server.notifications.filter((item) => !item.is_read).length }));
  const list = (route) => reply(route, { notifications: server.notifications, page: 1, limit: 20, total: server.notifications.length, total_pages: 1 });
  await page.route("**/api/notifications?**", list);
  await page.route("**/api/notifications", list);
  await page.route(/\/api\/notifications\/\d+\/read$/, (route) => {
    const id = Number(route.request().url().match(/notifications\/(\d+)\/read/)[1]);
    server.notifications = server.notifications.map((item) => (item.id === id ? { ...item, is_read: true } : item));
    return reply(route, { notification: server.notifications.find((item) => item.id === id) });
  });

  await page.route("**/api/messages/conversations", (route) => reply(route, { conversations: [
    { participant: otherDoctor, last_message: server.messages[304][0] },
    { participant: doctorUser, last_message: server.messages[303][0] },
  ] }));
  await page.route(/\/api\/messages\/conversations\/\d+$/, (route) => {
    const id = route.request().url().split("/").at(-1);
    server.historyRequests.push(id);
    return reply(route, { messages: server.messages[id], page: 1, limit: 50, total: 1, total_pages: 1 });
  });
  await page.route(/\/api\/messages\/\d+\/read$/, (route) => {
    const id = Number(route.request().url().match(/messages\/(\d+)\/read/)[1]);
    // The server reads the conversation's notification with its last message.
    server.notifications = server.notifications.map((item) => (Number(item.reference_id) === 303 ? { ...item, is_read: true } : item));
    server.messages[303] = server.messages[303].map((item) => (item.id === id ? { ...item, is_read: true } : item));
    return reply(route, { message: server.messages[303].find((item) => item.id === id) });
  });
  return server;
}

test("a message notification opens that conversation, in Arabic too", async ({ page }) => {
  const server = await setup(page);
  await page.addInitScript(() => localStorage.setItem("hcms-language", "ar"));
  await page.goto("/patient");

  await page.getByRole("button", { name: "الإشعارات، 1 غير مقروءة" }).click();
  const panel = page.getByRole("region", { name: "آخر الإشعارات" });
  await expect(panel).toContainText("وصلتك رسالة جديدة. افتح المحادثة للرد.");
  await panel.getByRole("button", { name: /رسالة جديدة/ }).click();

  await expect(page.getByRole("heading", { name: "Dr. Sara", level: 2 })).toBeVisible();
  await expect(page.locator("article").getByText("Please take the second dose tonight.")).toBeVisible();
  // Only the conversation the notification names is loaded (React StrictMode
  // repeats the first load in development), and the link is cleaned.
  expect([...new Set(server.historyRequests)]).toEqual(["303"]);
  await expect(page).toHaveURL(/\/patient\/messages$/);
  await expect(page.getByTestId("notification-badge")).toHaveCount(0);
});

test("reading the messages clears the bell without opening the notification", async ({ page }) => {
  const server = await setup(page);
  await page.goto("/patient/messages");
  await expect(page.getByTestId("notification-badge")).toHaveText("1");

  await page.getByRole("button", { name: /Dr\. Sara/ }).click();
  await expect(page.locator("article").getByText("Please take the second dose tonight.")).toBeVisible();
  await expect(page.getByTestId("notification-badge")).toHaveCount(0);
  expect(server.notifications[0].is_read).toBe(true);
});

test("a notification for another conversation switches to it while the page is open", async ({ page }) => {
  const server = await setup(page);
  await page.goto("/patient/messages");
  await page.getByRole("button", { name: /Dr\. Khaled/ }).click();
  await expect(page.locator("article").getByText("See you Sunday.")).toBeVisible();

  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  await page.getByRole("region", { name: "Latest notifications" }).getByRole("button", { name: /New message/ }).click();
  await expect(page.getByRole("heading", { name: "Dr. Sara", level: 2 })).toBeVisible();
  await expect(page.locator("article").getByText("Please take the second dose tonight.")).toBeVisible();
  expect(server.historyRequests).toEqual(["304", "303"]);
});

test.describe("the open conversation stays current", () => {
  test("a reply shows up within 5 seconds, is marked read and does not light the bell", async ({ page }) => {
    await page.clock.install();
    const server = await setup(page);
    await page.goto("/patient/messages?with=303");
    const bubbles = page.locator("article");
    await expect(bubbles.getByText("Please take the second dose tonight.")).toBeVisible();

    // Dr. Sara answers while the conversation is open.
    server.messages[303] = [...server.messages[303], message(502, 303, "And drink plenty of water.")];
    server.notifications = [messageNote(2, 303)];
    await page.clock.runFor(5000);

    await expect(bubbles.getByText("And drink plenty of water.")).toBeVisible();
    // The list preview follows the newest message (on phones the list is
    // hidden while a conversation is open).
    if (!test.info().project.name.includes("mobile")) {
      await expect(page.getByRole("button", { name: /Dr\. Sara/ })).toContainText("And drink plenty of water.");
    }
    await expect.poll(() => server.messages[303].every((item) => item.is_read)).toBe(true);
    await expect(page.getByTestId("notification-badge")).toHaveCount(0);
  });

  test("nothing changes on screen when there is nothing new", async ({ page }) => {
    await page.clock.install();
    const server = await setup(page);
    await page.goto("/patient/messages?with=303");
    await expect(page.locator("article")).toHaveCount(1);
    const before = server.historyRequests.length;

    for (let check = 1; check <= 3; check += 1) {
      await page.clock.runFor(5000);
      await expect.poll(() => server.historyRequests.length).toBe(before + check);
    }
    await expect(page.locator("article")).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveCount(0);
  });

  test("a hidden tab does not check, and checks again once shown", async ({ page }) => {
    await page.clock.install();
    const server = await setup(page);
    await page.goto("/patient/messages?with=303");
    await expect(page.locator("article")).toHaveCount(1);

    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const hiddenAt = server.historyRequests.length;
    await page.clock.runFor(20000);
    expect(server.historyRequests.length).toBe(hiddenAt);

    server.messages[303] = [...server.messages[303], message(503, 303, "Are you there?")];
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator("article").getByText("Are you there?")).toBeVisible();
  });

  test("a failed check keeps the conversation on screen", async ({ page }) => {
    await page.clock.install();
    await setup(page);
    await page.goto("/patient/messages?with=303");
    await expect(page.locator("article")).toHaveCount(1);

    await page.route(/\/api\/messages\/conversations\/\d+$/, (route) => reply(route, {}, 500));
    await page.clock.runFor(5000);
    await expect(page.locator("article").getByText("Please take the second dose tonight.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  });
});
