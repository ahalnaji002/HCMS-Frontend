import { expect, test } from "@playwright/test";
import { expectSaveFollowsChanges } from "./support/saveButton";

const token = "role-profile-browser-test-token";

const accounts = {
  DOCTOR: {
    path: "/doctor",
    link: "My profile",
    profile: { id: 2, full_name: "Dana Doctor", email: "dana@example.test", role: "DOCTOR", account_status: "ACTIVE", phone: "0592000002", specialization: "Family medicine", license_number: "LIC-77" },
    shows: ["Dana Doctor", "dana@example.test", "0592000002", "Family medicine", "LIC-77"],
  },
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
  // The header must be rendered before asking whether the phone menu exists.
  await expect(page.locator("#role-navigation")).toBeAttached();
  const menu = page.getByRole("button", { name: "Menu", exact: true });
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

  test(`${role} has their profile last in the sidebar`, async ({ page }) => {
    await setup(page, role);
    await expect(page.locator("#role-navigation").getByRole("link", { includeHidden: true }).last()).toHaveText(account.link);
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
      // The overview shows its own alert until the profile page replaces it, so
      // wait for this page's message before letting the request succeed.
      await expect(main.getByRole("alert").filter({ hasText: "Could not load your profile." })).toBeVisible();
      // The password card does not depend on the profile details.
      await expect(main.getByRole("button", { name: "Change password" })).toBeVisible();
      failed = false;
      await main.getByRole("button", { name: "Try again" }).click();
      await expect(main.getByText(account.shows[0], { exact: true })).toBeVisible();
    });
  }
}

async function startEditing(page, onPatch) {
  const { profile } = accounts.DOCTOR;
  await setup(page, "DOCTOR");
  await page.route("**/api/profile", (route) => route.request().method() === "PATCH"
    ? onPatch(route)
    : reply(route, { profile }));
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Edit profile" }).click();
  return main;
}

test("a doctor edits only their name and phone, and the header shows the new name", async ({ page }) => {
  const sent = [];
  const main = await startEditing(page, (route) => {
    sent.push(route.request().postDataJSON());
    return reply(route, { profile: { ...accounts.DOCTOR.profile, ...sent.at(-1) } });
  });
  await expect(main.getByRole("textbox")).toHaveCount(2);
  await main.getByLabel("Full name").fill(" Dana Updated ");
  await main.getByLabel("Phone number").fill("");
  await main.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your profile was updated." })).toBeVisible();
  expect(sent).toEqual([{ full_name: "Dana Updated", phone: null }]);
  await expect(main.getByText("Dana Updated", { exact: true })).toBeVisible();
  await expect(page.locator('[aria-controls="account-menu"]')).toHaveAccessibleName(/Dana Updated/);
});

test("a doctor profile is validated before anything is sent", async ({ page }) => {
  let requests = 0;
  const main = await startEditing(page, (route) => {
    requests += 1;
    return reply(route, {});
  });
  await main.getByLabel("Full name").fill("  ");
  await main.getByLabel("Phone number").fill("123");
  await main.getByRole("button", { name: "Save profile" }).click();
  await expect(main.getByText("Enter your full name.")).toBeVisible();
  await expect(main.getByText(/10-digit phone number/)).toBeVisible();
  expect(requests).toBe(0);

  await main.getByRole("button", { name: "Cancel" }).click();
  await expect(main.getByText("Dana Doctor", { exact: true })).toBeVisible();
});

test("a doctor sees which field the server rejected", async ({ page }) => {
  const main = await startEditing(page, (route) => route.fulfill({
    status: 400,
    json: { success: false, message: "Validation failed", errors: { phone: "phone is invalid" } },
  }));
  await main.getByLabel("Phone number").fill("0592000009");
  await main.getByRole("button", { name: "Save profile" }).click();
  await expect(main.getByLabel("Phone number")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert").filter({ hasText: "Could not save your profile." })).toBeVisible();
});

for (const [failure, message] of [["403", "no longer allowed"], ["500", "server could not save"], ["network", "Could not reach the server"]]) {
  test(`a doctor profile save ${failure} failure keeps what was typed`, async ({ page }) => {
    const main = await startEditing(page, (route) => failure === "network"
      ? route.abort("internetdisconnected")
      : reply(route, {}, Number(failure)));
    await main.getByLabel("Full name").fill("Dana Unsaved");
    await main.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(main.getByLabel("Full name")).toHaveValue("Dana Unsaved");
    await expect(page.locator('[aria-controls="account-menu"]')).toHaveAccessibleName(/Dana Doctor/);
  });
}

test("a corrected doctor field loses its error, and a blank-looking phone is rejected", async ({ page }) => {
  let requests = 0;
  const main = await startEditing(page, (route) => {
    requests += 1;
    return reply(route, {});
  });
  const phone = main.getByLabel("Phone number");
  await phone.fill("   ");
  await main.getByRole("button", { name: "Save profile" }).click();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await phone.fill("0592000003");
  await expect(phone).not.toHaveAttribute("aria-invalid", "true");
  expect(requests).toBe(0);
});

test("a doctor can only save once something changed", async ({ page }) => {
  const main = await startEditing(page, (route) => reply(route, {}));
  const save = main.getByRole("button", { name: "Save profile" });
  await expect(main.getByText("No changes to save yet.")).toBeVisible();
  await expectSaveFollowsChanges(save, main.getByLabel("Full name"), "Dana Doctor", "Dana Changed");
  await expectSaveFollowsChanges(save, main.getByLabel("Phone number"), "0592000002", "0592000009");
  await main.getByLabel("Full name").fill("  Dana Doctor  ");
  await expect(save).toBeDisabled();
});
