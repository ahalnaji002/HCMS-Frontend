import { expect, test } from "@playwright/test";
import { expectSaveFollowsChanges } from "./support/saveButton";

const token = "patient-profile-browser-test-token";
const patient = { id: 88, full_name: "Lina Patient", email: "lina@example.test", role: "PATIENT", status: "ACTIVE" };
const profile = {
  full_name: "Lina Patient",
  email: "lina@example.test",
  phone: "0591234567",
  national_id: "123456789",
  date_of_birth: "1998-04-12",
  gender: "FEMALE",
  address: "Nablus",
};
const dashboard = {
  active_treatment_plans: 0,
  pending_reminders: 0,
  active_emergency_alerts: 0,
  pending_assistance_requests: 0,
  unread_notifications: 0,
};
const reply = (route, data, status = 200) => route.fulfill({
  status,
  json: { success: status < 400, data },
});

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
});

async function setupPatient(page, intakeStatus = null, path = "/patient/profile") {
  await page.addInitScript((value) => localStorage.setItem("hcms_access_token", value), token);
  await page.route("**/api/auth/me", (route) => reply(route, { user: patient }));
  await page.route("**/api/patient/dashboard", (route) => reply(route, dashboard));
  await page.route("**/api/patient/intake", (route) => reply(route, {
    intake: intakeStatus ? { status: intakeStatus } : null,
  }));
  await page.route("**/api/patient/intake-correction-requests", (route) => reply(route, { requests: [] }));
  await page.route("**/api/patient/doctor-assignments", (route) => reply(route, { assignments: [] }));
  await page.route("**/api/patient/diagnoses", (route) => reply(route, { diagnoses: [] }));
  await page.route("**/api/patient/emergency-alerts", (route) => reply(route, { emergency_alerts: [] }));
  await page.route("**/api/profile", (route) => reply(route, { profile }));
  await page.goto(path);
}

test("patient can edit approved fields while email and National ID stay read-only", async ({ page }) => {
  await setupPatient(page);
  let savedPayload;
  await page.route("**/api/profile", (route) => {
    if (route.request().method() === "PATCH") {
      savedPayload = route.request().postDataJSON();
      return reply(route, { profile: { ...profile, ...savedPayload } });
    }
    return reply(route, { profile });
  });
  const section = page.locator("#patient-profile");
  await expect(section.getByText("123456789")).toBeVisible();
  await expect(section.getByText("lina@example.test")).toBeVisible();
  await section.getByRole("button", { name: "Edit profile" }).click();
  await section.getByLabel("Full name").fill("Lina Updated");
  await section.getByLabel("Phone number").fill("0561234567");
  await section.getByLabel("Date of birth").fill("1998-04-13");
  await section.getByLabel("Address").fill("Ramallah");
  await section.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "profile was updated" })).toBeVisible();
  expect(savedPayload).toEqual({
    full_name: "Lina Updated",
    phone: "0561234567",
    date_of_birth: "1998-04-13",
    gender: "FEMALE",
    address: "Ramallah",
  });
  expect(savedPayload).not.toHaveProperty("email");
  expect(savedPayload).not.toHaveProperty("national_id");
  await expect(page.locator('[aria-controls="account-menu"]')).toHaveAccessibleName(/Lina Updated/);
});

test("profile validates editable fields before sending a PATCH", async ({ page }) => {
  let patchCount = 0;
  await setupPatient(page);
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() === "PATCH") patchCount += 1;
    await reply(route, { profile });
  });
  const section = page.locator("#patient-profile");
  await section.getByRole("button", { name: "Edit profile" }).click();
  await section.getByLabel("Full name").fill("  ");
  await section.getByLabel("Phone number").fill("123");
  await section.getByLabel("Date of birth").fill("2099-01-01");
  await section.getByLabel("Gender").selectOption("");
  await section.getByLabel("Address").fill("x".repeat(256));
  await section.getByRole("button", { name: "Save profile" }).click();
  await expect(section.getByText("Enter your full name.")).toBeVisible();
  await expect(section.getByText(/10-digit phone number/)).toBeVisible();
  await expect(section.getByText("Date of birth cannot be in the future.")).toBeVisible();
  await expect(section.getByText("Select Male or Female.")).toBeVisible();
  await expect(section.getByText("Address must be 255 characters or fewer.")).toBeVisible();
  expect(patchCount).toBe(0);
});

test("profile maps backend validation errors to the corresponding field", async ({ page }) => {
  await setupPatient(page);
  await page.route("**/api/profile", (route) => route.request().method() === "PATCH"
    ? route.fulfill({ status: 400, json: { success: false, message: "Validation failed", errors: { phone: ["Invalid phone"] } } })
    : reply(route, { profile }));
  const section = page.locator("#patient-profile");
  await section.getByRole("button", { name: "Edit profile" }).click();
  await section.getByLabel("Phone number").fill("0597654321");
  await section.getByRole("button", { name: "Save profile" }).click();
  await expect(section.getByLabel("Phone number")).toHaveAttribute("aria-invalid", "true");
  await expect(section.getByText("This field was rejected by the server. Review it and try again.")).toBeVisible();
});

for (const failure of ["403", "500", "network"]) {
  test(`profile GET ${failure} shows a settled error and retry recovers`, async ({ page }) => {
    let failed = true;
    await setupPatient(page);
    await page.route("**/api/profile", (route) => {
      if (!failed) return reply(route, { profile });
      return failure === "network" ? route.abort("internetdisconnected") : reply(route, {}, Number(failure));
    });
    await page.reload();
    const section = page.locator("#patient-profile");
    await expect(section.getByRole("alert")).toBeVisible();
    await expect(section.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(section.getByText("Loading profile details...")).toHaveCount(0);
    failed = false;
    await section.getByRole("button", { name: "Try again" }).click();
    await expect(section.getByText("Lina Patient")).toBeVisible();
  });
}

for (const resource of [
  { name: "emergency alerts", path: "**/api/patient/emergency-alerts", errorText: "Could not load emergency alerts.", section: "#emergency-alerts", heading: "My recent alerts", page: "/patient/emergency-alerts" },
  { name: "doctor assignments", path: "**/api/patient/doctor-assignments", errorText: "Could not load your doctor assignments.", section: null, heading: "Doctors assigned to your care", page: "/patient" },
  { name: "diagnoses", path: "**/api/patient/diagnoses", errorText: "Could not load your diagnoses.", section: null, heading: "Doctors’ diagnoses", page: "/patient" },
]) {
  for (const failure of ["403", "500", "network"]) {
    test(`${resource.name} ${failure} failure is explicit and retryable`, async ({ page }) => {
      let failed = true;
      await setupPatient(page, "DOCTOR_ASSIGNED", resource.page);
      await page.route(resource.path, (route) => {
        if (!failed) return reply(route, resource.path.includes("diagnoses") ? { diagnoses: [] } : resource.path.includes("doctor-assignments") ? { assignments: [] } : { emergency_alerts: [] });
        return failure === "network" ? route.abort("internetdisconnected") : reply(route, {}, Number(failure));
      });
      await page.reload();
      const section = resource.section
        ? page.locator(resource.section)
        : page.getByRole("region", { name: resource.heading });
      const expectedError = failure === "403" ? "no longer have access"
        : failure === "500" ? "server could not load" : "Unable to connect to the server";
      await expect(section.getByRole("alert")).toContainText(expectedError);
      await expect(section.getByRole("button", { name: "Try again" })).toBeVisible();
      if (resource.name === "emergency alerts") {
        await expect(section.getByText("You have no emergency alerts yet.")).toHaveCount(0);
      }
      failed = false;
      await section.getByRole("button", { name: "Try again" }).click();
      await expect(section.getByRole("alert")).toHaveCount(0);
    });
  }
}

test("profile access loss after loading clears the previously visible profile", async ({ page }) => {
  let patchFailed = true;
  await setupPatient(page);
  await page.route("**/api/profile", (route) => {
    if (route.request().method() === "PATCH" && patchFailed) return reply(route, {}, 403);
    if (route.request().method() === "PATCH") return reply(route, { profile: { ...profile, full_name: "Updated" } });
    return reply(route, { profile });
  });
  const section = page.locator("#patient-profile");
  await expect(section.getByText("123456789")).toBeVisible();
  await section.getByRole("button", { name: "Edit profile" }).click();
  await section.getByLabel("Full name").fill("Should not remain visible");
  await section.getByRole("button", { name: "Save profile" }).click();
  // The save result shows in the page toast; the profile itself is cleared.
  await expect(page.getByRole("alert").filter({ hasText: "no longer have access" })).toBeVisible();
  await expect(section.getByText("123456789")).toHaveCount(0);
  await expect(section.getByText("Should not remain visible")).toHaveCount(0);
});

const passwordFields = ["Current password", "New password", "Confirm new password"];

function passwordUi(page) {
  const card = page.getByRole("region", { name: "Password", exact: true });
  const dialog = page.getByRole("dialog", { name: "Change password" });
  return {
    card,
    dialog,
    open: card.getByRole("button", { name: "Change password" }),
    field: (name) => dialog.getByLabel(name, { exact: true }),
    save: dialog.getByRole("button", { name: "Save password" }),
  };
}

test("the Password card shows a mask and opens a dialog with the three password fields", async ({ page }) => {
  await setupPatient(page);
  const ui = passwordUi(page);
  await expect(ui.card.getByText("••••••••")).toBeVisible();
  await expect(page.locator("#patient-profile form")).toHaveCount(0);
  await expect(ui.dialog).toBeHidden();
  await ui.open.click();
  await expect(ui.dialog).toBeVisible();
  await expect(ui.field("Current password")).toBeFocused();
  for (const name of passwordFields) {
    await expect(ui.field(name)).toHaveAttribute("type", "password");
  }
  await expect(ui.field("Current password")).toHaveAttribute("autocomplete", "current-password");
  await expect(ui.field("New password")).toHaveAttribute("autocomplete", "new-password");
  await expect(ui.field("Confirm new password")).toHaveAttribute("autocomplete", "new-password");
  await expect(ui.save).toBeVisible();
  await expect(ui.dialog.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(ui.dialog.getByRole("button", { name: "Close" })).toBeVisible();
});

async function fillPasswords(ui, current = "Current-pass1", next = "Brand-new-pass2") {
  await ui.field("Current password").fill(current);
  await ui.field("New password").fill(next);
  await ui.field("Confirm new password").fill(next);
}

const passwordPayload = {
  current_password: "Current-pass1",
  new_password: "Brand-new-pass2",
  new_password_confirmation: "Brand-new-pass2",
};

test("a successful password change sends three fields and keeps the patient signed in", async ({ page }) => {
  await setupPatient(page);
  const sent = [];
  await page.route("**/api/profile/password", (route) => {
    sent.push({ method: route.request().method(), body: route.request().postDataJSON() });
    return route.fulfill({ json: { success: true, message: "Password changed successfully" } });
  });
  const ui = passwordUi(page);
  await ui.open.click();
  await fillPasswords(ui);
  await ui.save.click();
  await expect(page.getByRole("status").filter({ hasText: "Your password was changed." })).toBeVisible();
  await expect(ui.dialog).toBeHidden();
  expect(sent).toEqual([{ method: "PATCH", body: passwordPayload }]);
  await expect(page).toHaveURL(/\/patient\/profile$/);
  expect(await page.evaluate(() => localStorage.getItem("hcms_access_token"))).toBe(token);
});

test("each password field has its own show and hide toggle that does not submit", async ({ page }) => {
  await setupPatient(page);
  let requests = 0;
  await page.route("**/api/profile/password", (route) => {
    requests += 1;
    return route.fulfill({ json: { success: true } });
  });
  const ui = passwordUi(page);
  await ui.open.click();
  await fillPasswords(ui);
  const toggles = ["Show current password", "Show new password", "Show password confirmation"];
  for (const [index, label] of toggles.entries()) {
    const toggle = ui.dialog.getByRole("button", { name: label });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    for (const [other, name] of passwordFields.entries()) {
      await expect(ui.field(name)).toHaveAttribute("type", other === index ? "text" : "password");
    }
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(ui.field(passwordFields[index])).toHaveAttribute("type", "password");
  }
  await expect(ui.dialog).toBeVisible();
  expect(requests).toBe(0);
});

const passwordFailures = [
  { name: "wrong current password", field: "Current password", shows: "The current password is incorrect.", status: 400, json: { success: false, message: "Validation failed", errors: { current_password: "current_password is incorrect" } } },
  { name: "inactive account", shows: "Your account is not allowed to change its password.", status: 403, json: { success: false, message: "Account is not active" } },
  { name: "rate limit", shows: "Too many attempts. Wait a few minutes, then try again.", status: 429, json: { success: false, message: "Too many requests, please try again later" } },
  { name: "server error", shows: "The server could not change your password. Try again.", status: 500, json: { success: false, message: "Internal server error" } },
  { name: "network failure", shows: "We could not reach the server, so your password change is not confirmed. Check your connection and try again." },
  { name: "unexpected status", shows: "We could not change your password. Check your details and try again.", status: 404, json: { success: false, message: "User not found" } },
];

for (const failure of passwordFailures) {
  test(`password change ${failure.name} keeps the dialog open and the patient signed in`, async ({ page }) => {
    await setupPatient(page);
    let failed = true;
    await page.route("**/api/profile/password", (route) => {
      if (!failed) return route.fulfill({ json: { success: true } });
      return failure.status
        ? route.fulfill({ status: failure.status, json: failure.json })
        : route.abort("internetdisconnected");
    });
    const ui = passwordUi(page);
    await ui.open.click();
    await fillPasswords(ui);
    await ui.save.click();
    await expect(ui.dialog.getByRole("alert")).toContainText(failure.shows);
    await expect(ui.dialog).toBeVisible();
    await expect(ui.field("Current password")).toHaveValue("Current-pass1");
    await expect(ui.save).toBeEnabled();
    // A wrong password is fixed in its field; anything else is retried with Save.
    await expect(failure.field ? ui.field(failure.field) : ui.save).toBeFocused();
    await expect(page).toHaveURL(/\/patient\/profile$/);
    expect(await page.evaluate(() => localStorage.getItem("hcms_access_token"))).toBe(token);

    failed = false;
    await ui.save.click();
    await expect(ui.dialog).toBeHidden();
  });
}

test("while the password is saving, Save shows progress and the dialog cannot be dismissed", async ({ page }) => {
  await setupPatient(page);
  let requests = 0;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/profile/password", async (route) => {
    requests += 1;
    await held;
    await route.fulfill({ json: { success: true } });
  });
  const ui = passwordUi(page);
  await ui.open.click();
  await fillPasswords(ui);
  await ui.save.click();

  const saving = ui.dialog.getByRole("button", { name: "Saving..." });
  await expect(saving).toBeDisabled();
  await expect(saving).toHaveAttribute("aria-busy", "true");
  await expect(ui.dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await expect(ui.dialog.getByRole("button", { name: "Close" })).toBeDisabled();
  for (const name of passwordFields) await expect(ui.field(name)).not.toBeEditable();
  // Chromium lets a second Escape bypass a cancelled close request.
  for (let press = 0; press < 3; press += 1) await page.keyboard.press("Escape");
  await ui.field("Confirm new password").press("Enter");
  await expect(ui.dialog).toBeVisible();
  await expect(saving).toBeDisabled();
  expect(requests).toBe(1);

  release();
  await expect(page.getByRole("status").filter({ hasText: "Your password was changed." })).toBeVisible();
  await expect(ui.dialog).toBeHidden();
});

// Back cannot be blocked with the current router, so the result must still arrive.
test("a password change that fails after the patient goes back is still reported", async ({ page }) => {
  await setupPatient(page, null, "/patient");
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/profile/password", async (route) => {
    await held;
    await route.fulfill({ status: 500, json: { success: false } });
  });
  // Move to the profile inside the app, so Back does not reload the page.
  await expect(page.locator("main")).toBeVisible();
  await page.evaluate(() => {
    history.pushState({}, "", "/patient/profile");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  const ui = passwordUi(page);
  await ui.open.click();
  await fillPasswords(ui);
  await ui.save.click();
  await expect(ui.dialog.getByRole("button", { name: "Saving..." })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/patient$/);
  await expect(ui.dialog).toHaveCount(0);

  release();
  await expect(page.getByRole("alert").filter({ hasText: "The server could not change your password. Try again." })).toBeVisible();
});

test("Escape, Cancel and Close dismiss the password dialog and clear it, a backdrop click does not", async ({ page }) => {
  await setupPatient(page);
  await page.route("**/api/profile/password", (route) => route.fulfill({ status: 500, json: { success: false } }));
  const ui = passwordUi(page);
  const dismissals = [
    () => page.keyboard.press("Escape"),
    () => ui.dialog.getByRole("button", { name: "Cancel" }).click(),
    () => ui.dialog.getByRole("button", { name: "Close" }).click(),
  ];
  await ui.open.click();
  for (const dismiss of dismissals) {
    await fillPasswords(ui);
    await ui.dialog.getByRole("button", { name: "Show new password" }).click();
    await ui.save.click();
    await expect(ui.dialog.getByRole("alert")).toBeVisible();

    // A click on the dimmed page behind the dialog must not lose what was typed.
    await page.mouse.click(5, 5);
    await expect(ui.dialog).toBeVisible();
    await expect(ui.field("Current password")).toHaveValue("Current-pass1");

    await dismiss();
    await expect(ui.dialog).toBeHidden();
    await ui.open.click();
    for (const name of passwordFields) {
      await expect(ui.field(name)).toHaveValue("");
      await expect(ui.field(name)).toHaveAttribute("type", "password");
    }
    await expect(ui.dialog.getByRole("button", { name: "Show new password" })).toHaveAttribute("aria-pressed", "false");
    await expect(ui.dialog.getByRole("alert")).toHaveCount(0);
  }
});

test("the Password card and dialog work in Arabic, right to left, within the screen", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("hcms-language", "ar"));
  await setupPatient(page);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const card = page.getByRole("region", { name: "كلمة المرور", exact: true });
  await card.getByRole("button", { name: "تغيير كلمة المرور" }).click();
  const dialog = page.getByRole("dialog", { name: "تغيير كلمة المرور" });
  for (const name of ["كلمة المرور الحالية", "كلمة المرور الجديدة", "تأكيد كلمة المرور الجديدة"]) {
    await expect(dialog.getByLabel(name, { exact: true })).toBeInViewport();
  }
  for (const name of ["إظهار كلمة المرور الحالية", "حفظ كلمة المرور", "إلغاء", "إغلاق"]) {
    await expect(dialog.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  const overflow = await dialog.evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

const passwordRules = "Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.";

test("the new password rules are visible before anything is submitted", async ({ page }) => {
  await setupPatient(page);
  const ui = passwordUi(page);
  await ui.open.click();
  await expect(ui.dialog.getByText(passwordRules)).toBeVisible();
  await expect(ui.field("New password")).toHaveAccessibleDescription(passwordRules);
});

const policyError = "The new password needs at least 8 characters with an uppercase letter, a lowercase letter, and a number.";
const clientCases = [
  { name: "all fields empty", values: ["", "", ""], errors: ["Enter your current password.", "Enter a new password.", "Confirm your new password."] },
  { name: "a new password shorter than 8 characters", values: ["Current-pass1", "Short1a", "Short1a"], errors: [null, policyError, null] },
  { name: "no uppercase letter", values: ["Current-pass1", "brand-new-pass2", "brand-new-pass2"], errors: [null, policyError, null] },
  { name: "no lowercase letter", values: ["Current-pass1", "BRAND-NEW-PASS2", "BRAND-NEW-PASS2"], errors: [null, policyError, null] },
  { name: "no number", values: ["Current-pass1", "Brand-new-pass", "Brand-new-pass"], errors: [null, policyError, null] },
  { name: "the current password again", values: ["Current-pass1", "Current-pass1", "Current-pass1"], errors: [null, "The new password must be different from the current one.", null] },
  { name: "a confirmation that does not match", values: ["Current-pass1", "Brand-new-pass2", "Brand-new-pass3"], errors: [null, null, "The passwords do not match."] },
];

const expectFirstErrorFocused = (ui, errors) =>
  expect(ui.field(passwordFields[errors.findIndex(Boolean)])).toBeFocused();

async function expectFieldErrors(ui, errors) {
  for (const [index, name] of passwordFields.entries()) {
    if (errors[index]) {
      await expect(ui.field(name)).toHaveAttribute("aria-invalid", "true");
      await expect(ui.field(name)).toHaveAccessibleDescription(new RegExp(errors[index].replaceAll(".", "\\.")));
      await expect(ui.dialog.getByRole("alert").filter({ hasText: errors[index] })).toBeVisible();
    } else {
      await expect(ui.field(name)).not.toHaveAttribute("aria-invalid", "true");
    }
  }
  await expect(ui.dialog.getByRole("alert")).toHaveCount(errors.filter(Boolean).length);
}

for (const invalid of clientCases) {
  test(`password change with ${invalid.name} is reported under the field and not sent`, async ({ page }) => {
    await setupPatient(page);
    let requests = 0;
    await page.route("**/api/profile/password", (route) => {
      requests += 1;
      return route.fulfill({ json: { success: true } });
    });
    const ui = passwordUi(page);
    await ui.open.click();
    for (const [index, name] of passwordFields.entries()) await ui.field(name).fill(invalid.values[index]);
    await ui.save.click();
    await expectFieldErrors(ui, invalid.errors);
    await expectFirstErrorFocused(ui, invalid.errors);
    await expect(ui.dialog).toBeVisible();
    expect(requests).toBe(0);
  });
}

test("saving again with the same errors moves focus back to the field", async ({ page }) => {
  await setupPatient(page);
  const ui = passwordUi(page);
  await ui.open.click();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await ui.save.click();
    await expect(ui.field("Current password")).toBeFocused();
  }
});

test("a password field error goes away when the field is edited, and on reopening", async ({ page }) => {
  await setupPatient(page);
  const ui = passwordUi(page);
  await ui.open.click();
  await ui.save.click();
  await ui.field("New password").fill("B");
  await expectFieldErrors(ui, ["Enter your current password.", null, "Confirm your new password."]);
  await page.keyboard.press("Escape");
  await ui.open.click();
  await expectFieldErrors(ui, [null, null, null]);
});

test("the password dialog stays usable on screen when every field has an error", async ({ page }) => {
  await setupPatient(page);
  const ui = passwordUi(page);
  await ui.open.click();
  await ui.save.click();
  await expect(ui.dialog.getByRole("alert")).toHaveCount(3);
  await ui.save.scrollIntoViewIfNeeded();
  await expect(ui.save).toBeInViewport({ ratio: 1 });
});

const rejectPasswordChange = (page, errors) => page.route("**/api/profile/password", (route) => route.fulfill({
  status: 400,
  json: { success: false, message: "Validation failed", ...(errors && { errors }) },
}));

// The messages are the ones the API sends.
const serverCases = [
  { errors: { current_password: "current_password is incorrect" }, shown: ["The current password is incorrect.", null, null] },
  { errors: { current_password: "current_password is required and must be a non-empty string" }, shown: ["Enter your current password.", null, null] },
  { errors: { new_password: "new_password must not exceed 72 UTF-8 bytes" }, shown: [null, "Password must be 72 bytes or fewer.", null] },
  { errors: { new_password: "new_password must be different from current_password" }, shown: [null, "The new password must be different from the current one.", null] },
  { errors: { new_password: "new_password must contain at least one digit" }, shown: [null, policyError, null] },
  { errors: { new_password_confirmation: "new_password_confirmation must match new_password" }, shown: [null, null, "The passwords do not match."] },
  {
    errors: {
      current_password: "current_password is incorrect",
      new_password: "new_password is required and must be a string",
      new_password_confirmation: "new_password_confirmation is required and must be a string",
    },
    shown: ["The current password is incorrect.", "Enter a new password.", "Confirm your new password."],
  },
  // Wording the dialog does not know must not be guessed into a specific reason.
  { errors: { current_password: "current_password was refused" }, shown: ["The current password was not accepted.", null, null] },
  { errors: { new_password: "new_password was used recently" }, shown: [null, "The new password was not accepted. Choose a different one.", null] },
  { errors: { new_password_confirmation: "new_password_confirmation was refused" }, shown: [null, null, "The password confirmation was not accepted."] },
];

for (const [number, rejection] of serverCases.entries()) {
  test(`server rejection ${number + 1} (${Object.keys(rejection.errors).join(", ")}) is shown under each rejected field`, async ({ page }) => {
    await setupPatient(page);
    await rejectPasswordChange(page, rejection.errors);
    const ui = passwordUi(page);
    await ui.open.click();
    await fillPasswords(ui);
    await ui.save.click();
    await expectFieldErrors(ui, rejection.shown);
    await expectFirstErrorFocused(ui, rejection.shown);
    await expect(ui.dialog).toBeVisible();
    await expect(ui.field("Current password")).toHaveValue("Current-pass1");
    await expect(page).toHaveURL(/\/patient\/profile$/);
    expect(await page.evaluate(() => localStorage.getItem("hcms_access_token"))).toBe(token);
  });
}

// Nothing to put under a field: a key the dialog has no input for, or no keys.
for (const errors of [{ body: "request body must be a JSON object" }, undefined]) {
  test(`a 400 ${errors ? "for something other than a field" : "without field errors"} shows a general message`, async ({ page }) => {
    await setupPatient(page);
    await rejectPasswordChange(page, errors);
    const ui = passwordUi(page);
    await ui.open.click();
    await fillPasswords(ui);
    await ui.save.click();
    await expect(ui.dialog.getByRole("alert")).toHaveText("We could not change your password. Check your details and try again.");
    await expect(ui.dialog).toBeVisible();
  });
}

test("a new password over 72 bytes is rejected before anything is sent", async ({ page }) => {
  await setupPatient(page);
  let requests = 0;
  await page.route("**/api/profile/password", (route) => {
    requests += 1;
    return route.fulfill({ json: { success: true } });
  });
  const ui = passwordUi(page);
  await ui.open.click();
  // 73 bytes in only 39 characters: the limit counts bytes.
  await fillPasswords(ui, "Current-pass1", `Aa1${"é".repeat(35)}`);
  await ui.save.click();
  await expect(ui.dialog.getByText("Password must be 72 bytes or fewer.")).toBeVisible();
  await expect(ui.field("New password")).toBeFocused();
  expect(requests).toBe(0);
});

test("the dialog tells password managers which account is changing", async ({ page }) => {
  await setupPatient(page);
  const ui = passwordUi(page);
  await ui.open.click();
  const username = ui.dialog.locator('input[autocomplete="username"]');
  await expect(username).toHaveValue("lina@example.test");
  await expect(username).toBeHidden();
});

test("the patient has their profile last in the sidebar", async ({ page }) => {
  await setupPatient(page);
  await expect(page.locator("#role-navigation").getByRole("link", { includeHidden: true }).last()).toHaveText("My profile");
});

test("the patient can only save the profile once something changed", async ({ page }) => {
  await setupPatient(page);
  const section = page.locator("#patient-profile");
  await section.getByRole("button", { name: "Edit profile" }).click();
  const save = section.getByRole("button", { name: "Save profile" });
  await expect(section.getByText("No changes to save yet.")).toBeVisible();
  await expectSaveFollowsChanges(save, section.getByLabel("Full name"), "Lina Patient", "Lina Changed");
  await expectSaveFollowsChanges(save, section.getByLabel("Date of birth"), "1998-04-12", "1998-04-13");
  await section.getByLabel("Gender").selectOption("MALE");
  await expect(save).toBeEnabled();
  await section.getByLabel("Gender").selectOption("FEMALE");
  await expect(save).toBeDisabled();
});

test("submitted health information can only be saved once something changed", async ({ page }) => {
  await setupPatient(page);
  await page.route("**/api/patient/intake", (route) => reply(route, {
    intake: {
      status: "SUBMITTED",
      current_problem: "Headache",
      symptoms: "Pain",
      symptom_onset: "Last week",
      chronic_conditions_answer: "NO",
      chronic_conditions_details: null,
      medications_answer: "NO",
      medications_details: null,
      allergies_answer: "UNKNOWN",
      allergies_details: null,
      additional_information: null,
    },
  }));
  await page.goto("/patient/health-information");
  const section = page.locator("#patient-intake");
  const save = section.getByRole("button", { name: "Save changes" });
  await expectSaveFollowsChanges(save, section.getByLabel("What current health problem"), "Headache", "Migraine");

  // Details typed for a YES answer stop counting when the answer goes back.
  const medication = section.getByRole("combobox", { name: "Are you currently taking medication?" });
  await medication.selectOption("YES");
  await section.getByLabel("List the medicines you take").fill("Aspirin");
  await expect(save).toBeEnabled();
  await medication.selectOption("NO");
  await expect(save).toBeDisabled();
});
