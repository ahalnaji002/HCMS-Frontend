import { expect, test } from "@playwright/test";

const token = "role-profile-browser-test-token";

const accounts = {
  NGO: {
    path: "/ngo",
    link: "Organization profile",
    profile: { id: 3, full_name: "Noor Coordinator", email: "noor@example.test", role: "NGO", account_status: "ACTIVE", phone: null, organization_name: "Relief Hands", registration_number: "NGO-2044", address: "Gaza City", contact_phone: "082000000" },
    shows: ["Noor Coordinator", "noor@example.test", "Relief Hands", "NGO-2044", "Gaza City", "082000000", "—"],
  },
  ADMIN: {
    path: "/admin",
    link: "Admin profile",
    profile: { id: 1, full_name: "Adam Admin", email: "adam@example.test", role: "ADMIN", account_status: "ACTIVE", phone: "0591000001" },
    shows: ["Adam Admin", "adam@example.test", "0591000001"],
  },
};

const reply = (route, data, status = 200) => route.fulfill({
  status,
  json: { success: status < 400, data },
});

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
});

async function setup(page, role, path = `${accounts[role].path}/profile`) {
  const { id, full_name, email, account_status: status } = accounts[role].profile;
  await page.addInitScript((value) => localStorage.setItem("hcms_access_token", value), token);
  await page.route("**/api/auth/me", (route) => reply(route, { user: { id, full_name, email, role, status } }));
  await page.route("**/api/profile", (route) => reply(route, { profile: accounts[role].profile }));
  await page.goto(path);
}

async function openSidebarLink(page, name) {
  const menu = page.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("link", { name, exact: true }).click();
}

for (const [role, account] of Object.entries(accounts)) {
  test(`${role} opens their profile from the sidebar`, async ({ page }) => {
    await setup(page, role, account.path);
    await openSidebarLink(page, account.link);
    await expect(page).toHaveURL(new RegExp(`${account.path}/profile$`));
    await expect(page.getByRole("heading", { level: 1, name: account.link })).toBeVisible();
    const main = page.getByRole("main");
    for (const value of account.shows) await expect(main.getByText(value, { exact: true })).toBeVisible();
    await expect(main.getByRole("textbox")).toHaveCount(0);
  });

  test(`${role} changes their password and stays signed in`, async ({ page }) => {
    await setup(page, role);
    const sent = [];
    await page.route("**/api/profile/password", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: { success: true } });
    });
    await page.getByRole("region", { name: "Password", exact: true }).getByRole("button", { name: "Change password" }).click();
    const dialog = page.getByRole("dialog", { name: "Change password" });
    await dialog.getByLabel("Current password", { exact: true }).fill("Current-pass1");
    await dialog.getByLabel("New password", { exact: true }).fill("Brand-new-pass2");
    await dialog.getByLabel("Confirm new password", { exact: true }).fill("Brand-new-pass2");
    await dialog.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your password was changed." })).toBeVisible();
    await expect(dialog).toBeHidden();
    expect(sent).toEqual([{ current_password: "Current-pass1", new_password: "Brand-new-pass2", new_password_confirmation: "Brand-new-pass2" }]);
    expect(await page.evaluate(() => localStorage.getItem("hcms_access_token"))).toBe(token);
  });

  for (const failure of ["500", "network"]) {
    test(`${role} profile load ${failure} failure can be retried`, async ({ page }) => {
      await setup(page, role, account.path);
      let failed = true;
      await page.route("**/api/profile", (route) => {
        if (!failed) return reply(route, { profile: account.profile });
        return failure === "network" ? route.abort("internetdisconnected") : reply(route, {}, 500);
      });
      await openSidebarLink(page, account.link);
      const main = page.getByRole("main");
      await expect(main.getByRole("alert")).toBeVisible();
      // The password card does not depend on the profile details.
      await expect(main.getByRole("button", { name: "Change password" })).toBeVisible();
      failed = false;
      await main.getByRole("button", { name: "Try again" }).click();
      await expect(main.getByText(account.shows[0], { exact: true })).toBeVisible();
    });
  }
}
