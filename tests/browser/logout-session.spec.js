import { test, expect } from '@playwright/test';

// Synthetic contract fixtures (FR-1.6): these tests never contact a real backend.
const TOKEN = 'session-token';
const credentials = { email: 'browser@hcms.test', password: 'TestPassword123' };
const account = (role) => ({ id: 7, full_name: `Test ${role}`, role, status: 'ACTIVE' });
const reply = (route, data, status = 200) => route.fulfill({ status, json: { success: status < 400, data } });
const storedToken = (page) => page.evaluate(() => localStorage.getItem('hcms_access_token'));
const endedTitle = (page) => page.getByText('Your session has ended', { exact: true });
const endedText = 'For your security your session has ended. Sign in again to continue where you were.';

// Routes on the context, so every tab of the "browser" sees the same backend.
async function backend(context, role = 'NGO') {
  await context.route('**/api/**', (route) => route.abort('blockedbyclient'));
  await context.route('**/api/auth/me', (route) => reply(route, { user: account(role) }));
  await context.route('**/api/auth/login', (route) => reply(route, { token: TOKEN, user: account(role) }));
  await context.route(`**/api/${role.toLowerCase()}/dashboard`, (route) => reply(route, {}));
}

async function signIn(page) {
  await page.goto('/login');
  await page.getByLabel('Email address', { exact: true }).fill(credentials.email);
  await page.getByLabel('Password', { exact: true }).fill(credentials.password);
  await page.locator('button[type=submit]').click();
  await expect(page.locator('[aria-controls="account-menu"]')).toBeVisible();
}

async function logOut(page) {
  await page.locator('[aria-controls="account-menu"]').click();
  await page.getByRole('button', { name: /log out/i }).click();
}

// Holds the logout request open until the test decides how the server answers.
async function holdLogout(context) {
  let resolve;
  const held = new Promise((done) => { resolve = done; });
  await context.route('**/api/auth/logout', (route) => resolve(route));
  return held;
}

for (const role of ['PATIENT', 'DOCTOR', 'NGO', 'ADMIN']) {
  test(`${role} is signed out at once and the server is told to end the session`, async ({ page, context }) => {
    await backend(context, role);
    const logoutCall = holdLogout(context);
    await signIn(page);

    await logOut(page);
    // The server has not answered yet.
    const route = await (await logoutCall);
    await expect(page).toHaveURL(/\/login$/);
    expect(await storedToken(page)).toBeNull();
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers().authorization).toBe(`Bearer ${TOKEN}`);
    await reply(route, {});
  });
}

for (const failure of ['401', '500', 'network']) {
  test(`a logout call failing with ${failure} stays silent`, async ({ page, context }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error));
    await backend(context);
    await context.route('**/api/auth/logout', (route) => failure === 'network'
      ? route.abort('internetdisconnected') : reply(route, {}, Number(failure)));
    await signIn(page);

    const settled = failure === 'network'
      ? page.waitForEvent('requestfailed', (request) => request.url().endsWith('/api/auth/logout'))
      : page.waitForResponse('**/api/auth/logout');
    await logOut(page);
    await settled;
    await expect(page).toHaveURL(/\/login$/);
    await page.reload();
    await expect(page.locator('#email')).toBeVisible();
    await expect(endedTitle(page)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('a late 401 from logout does not end the next session', async ({ page, context }) => {
  await backend(context);
  const logoutCall = holdLogout(context);
  await signIn(page);
  await logOut(page);
  const route = await (await logoutCall);
  await page.locator('#email').fill(credentials.email);
  await page.locator('#password').fill(credentials.password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/ngo$/);

  const answered = page.waitForResponse('**/api/auth/logout');
  await reply(route, {}, 401);
  await answered;
  await page.locator('[aria-controls="account-menu"]').click();
  await expect(page.getByRole('button', { name: /log out/i })).toBeVisible();
  expect(await storedToken(page)).toBe(TOKEN);
});

async function twoSignedInTabs(context) {
  const first = await context.newPage();
  await signIn(first);
  const second = await context.newPage();
  await second.goto('/ngo');
  await expect(second.locator('[aria-controls="account-menu"]')).toBeVisible();
  return [first, second];
}

// The next dashboard request of this tab is refused, as for an ended session.
async function endSession(page) {
  await page.route('**/api/ngo/dashboard', (route) => reply(route, {}, 401));
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
}

test('logging out signs the other tabs out quietly', async ({ context }) => {
  await backend(context);
  await context.route('**/api/auth/logout', (route) => reply(route, {}));
  const [first, second] = await twoSignedInTabs(context);

  await logOut(first);
  await expect(second).toHaveURL(/\/login$/);
  await expect(second.locator('#email')).toBeVisible();
  await expect(endedTitle(second)).toHaveCount(0);
});

test('an ended session shows the message in every tab', async ({ context }) => {
  await backend(context);
  const [first, second] = await twoSignedInTabs(context);

  await endSession(first);
  for (const tab of [first, second]) {
    await expect(tab).toHaveURL(/\/login$/);
    await expect(endedTitle(tab)).toBeVisible();
    await expect(tab.getByText(endedText)).toBeVisible();
  }
});

test('an ended session after an earlier logout still shows the message in other tabs', async ({ context }) => {
  await backend(context);
  await context.route('**/api/auth/logout', (route) => reply(route, {}));
  const page = await context.newPage();
  await signIn(page);
  await logOut(page);
  await expect(page).toHaveURL(/\/login$/);
  await page.close();

  const [first, second] = await twoSignedInTabs(context);
  await endSession(first);
  await expect(endedTitle(second)).toBeVisible();
});

test('a tab left on the login page does not report an ended session after its own logout', async ({ context }) => {
  await backend(context);
  await context.route('**/api/auth/logout', (route) => reply(route, {}));
  const waiting = await context.newPage();
  await waiting.goto('/login');
  const other = await context.newPage();
  await signIn(other);

  await endSession(other);
  await signIn(waiting);
  await logOut(waiting);
  await expect(waiting).toHaveURL(/\/login$/);
  await expect(waiting.locator('#email')).toBeVisible();
  await expect(endedTitle(waiting)).toHaveCount(0);
});

test('a late 401 from an earlier session does not end the next one', async ({ page, context }) => {
  await backend(context);
  await context.route('**/api/auth/logout', (route) => reply(route, {}));
  let held;
  const oldRequest = new Promise((done) => { held = done; });
  let isFirst = true;
  await page.route('**/api/ngo/dashboard', (route) => {
    if (!isFirst) return route.fallback();
    isFirst = false;
    return held(route);
  });
  await signIn(page);
  const route = await oldRequest;
  await logOut(page);
  await context.route('**/api/auth/login', (request) => reply(request, { token: 'next-token', user: account('NGO') }));
  await page.locator('#email').fill(credentials.email);
  await page.locator('#password').fill(credentials.password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/ngo$/);

  const answered = page.waitForResponse((response) => response.status() === 401);
  await reply(route, {}, 401);
  await answered;
  await page.locator('[aria-controls="account-menu"]').click();
  await expect(page.getByRole('button', { name: /log out/i })).toBeVisible();
  expect(await storedToken(page)).toBe('next-token');
});

test('a tab still loading when the session ends elsewhere shows the message', async ({ context }) => {
  await backend(context);
  const first = await context.newPage();
  await signIn(first);
  const second = await context.newPage();
  // Development mode asks twice: hold every request.
  const restoring = [];
  await second.route('**/api/auth/me', (route) => restoring.push(route));
  await second.goto('/ngo');
  await expect.poll(() => restoring.length).toBe(2);

  await endSession(first);
  for (const route of restoring) await reply(route, { user: account('NGO') });
  await expect(second).toHaveURL(/\/login$/);
  await expect(endedTitle(second)).toBeVisible();
});
