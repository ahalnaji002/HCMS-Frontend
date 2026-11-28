import { expect, test } from "@playwright/test";

// Pre-release D2: page titles (FE-08), skip link (FE-09), and loading only
// the language in use (FE-07).

const reply = (route, data, status = 200) => route.fulfill({ status, json: { success: status < 400, data } });
const doctor = { id: 20, full_name: "Dr. Title", role: "DOCTOR", status: "ACTIVE" };

async function setupDoctor(page) {
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
  await page.addInitScript(() => localStorage.setItem("hcms_access_token", "d2-doctor-token"));
  await page.route("**/api/auth/me", (route) => reply(route, { user: doctor }));
  await page.route("**/api/doctor/dashboard", (route) =>
    reply(route, { active_patients: 1, assigned_emergency_alerts: 0, submitted_assistance_requests: 0 }));
  await page.route("**/api/doctor/patients", (route) => reply(route, { patients: [{ id: 1, full_name: "Title Patient" }] }));
  await page.route("**/api/doctor/patients/*/**", (route) => reply(route, {}, 404));
  await page.route("**/api/doctor/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
}

test("each page names itself in the browser tab (FE-08)", async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));

  await page.goto("/login");
  await expect(page).toHaveTitle("Log in · HCMS");

  await page.goto("/nowhere");
  await expect(page).toHaveTitle("Page not found · HCMS");
});

test("role pages take their title from the page heading (FE-08)", async ({ page }) => {
  await setupDoctor(page);
  await page.goto("/doctor/patients");

  const heading = (await page.getByRole("heading", { level: 1 }).innerText()).trim();
  await expect(page).toHaveTitle(`${heading} · HCMS`);
});

test("the first Tab stop skips to the main content (FE-09)", async ({ page, isMobile }) => {
  test.skip(isMobile, "Keyboard navigation.");
  await setupDoctor(page);
  await page.goto("/doctor/patients");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(page.locator("main#main-content")).toBeFocused();
});

test.describe("language files", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("Arabic visitors do not download the English file; switching fetches it (FE-07)", async ({ page }) => {
    await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
    const englishRequests = [];
    page.on("request", (request) => {
      if (/\/i18n\/en\.json|\/assets\/en-[\w-]+\.js/.test(request.url())) englishRequests.push(request.url());
    });

    await page.goto("/login");
    await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toBeVisible();
    expect(englishRequests).toEqual([]);

    await page.getByRole("button", { name: "التبديل إلى الإنجليزية" }).click();
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    expect(englishRequests.length).toBeGreaterThan(0);
  });

  test("a visitor who chose English gets English on the first paint (FE-07)", async ({ page }) => {
    await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
    await page.addInitScript(() => localStorage.setItem("hcms-language", "en"));

    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "تسجيل الدخول" })).toHaveCount(0);
  });
});
