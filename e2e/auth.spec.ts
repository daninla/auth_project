import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { generateSync } from 'otplib';
import { OUTBOX_DIR } from './env';

const PASSWORD = 'correct horse battery staple';
const NEW_PASSWORD = 'a completely different passphrase';
const uniqueEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;

/** `stepOffset` 1 gives the next, still unused, time step without waiting. */
const totp = (secret: string, stepOffset = 0) =>
  generateSync({ secret, epoch: Math.floor(Date.now() / 1000) + stepOffset * 30 });

async function register(page: Page, email: string) {
  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel('Repeat password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Account created')).toBeVisible();
}

async function submitLogin(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

const securityHeading = (page: Page) =>
  page.getByRole('heading', { name: 'Security', exact: true });

async function signUp(page: Page) {
  const email = uniqueEmail();
  await register(page, email);
  await submitLogin(page, email);
  await expect(securityHeading(page)).toBeVisible();
  return email;
}

async function secondDevice(browser: Browser, email: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await submitLogin(page, email);
  await expect(securityHeading(page)).toBeVisible();
  return page;
}

async function confirmWithPassword(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Confirm' }).click();
}

test('register, enable 2FA, sign in with TOTP and with a backup code', async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole('button', { name: 'Enable two-factor authentication' }).click();
  await confirmWithPassword(page);
  const secret = (await page.locator('code').textContent())!.trim();
  await page.getByLabel('Code from the app').fill(totp(secret));
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  const codeItems = page.getByRole('list', { name: 'Backup codes' }).getByRole('listitem');
  await expect(codeItems).toHaveCount(10);
  const codes = await codeItems.allTextContents();
  await page.getByRole('button', { name: 'I have saved my codes' }).click();
  await expect(page.getByText('10 unused codes left')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await submitLogin(page, email);
  await page.getByLabel('Authentication code').fill(totp(secret, 1));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(securityHeading(page)).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await submitLogin(page, email);
  await page.getByRole('button', { name: 'Use a backup code' }).click();
  await page.getByLabel('Backup code').fill(codes[0]!);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('9 unused codes left')).toBeVisible();
});

test('session survives a reload and revoking another device signs it out', async ({
  page,
  browser,
}) => {
  const email = await signUp(page);
  await page.reload();
  await expect(securityHeading(page)).toBeVisible();
  const other = await secondDevice(browser, email);

  await page.getByRole('link', { name: 'Sessions' }).click();
  await page.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByRole('button', { name: 'Revoke' })).toHaveCount(0);

  await other.reload();
  await expect(other.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await other.context().close();
});

test('two tabs refreshing at once keep the session', async ({ page, context }) => {
  await signUp(page);
  const second = await context.newPage();
  await second.goto('/settings/security');
  await expect(securityHeading(second)).toBeVisible();
  await Promise.all([page.reload(), second.reload()]);
  await expect(securityHeading(page)).toBeVisible();
  await expect(securityHeading(second)).toBeVisible();
});

test('change password, then recover with a reset link', async ({ page, browser }) => {
  const email = await signUp(page);
  const other = await secondDevice(browser, email);

  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel('Repeat new password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Other devices were signed out')).toBeVisible();
  await other.reload();
  await expect(other.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  // The new password works and the old one does not.
  await other.getByLabel('Email').fill(email);
  await other.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await other.getByRole('button', { name: 'Sign in' }).click();
  await expect(other.getByText('Invalid email or password')).toBeVisible();
  await other.getByLabel('Password', { exact: true }).fill(NEW_PASSWORD);
  await other.getByRole('button', { name: 'Sign in' }).click();
  await expect(securityHeading(other)).toBeVisible();
  await other.getByRole('button', { name: 'Sign out' }).click();

  await other.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(other.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await other.getByLabel('Email').fill(email);
  await other.getByRole('button', { name: 'Send reset link' }).click();
  await expect(other.getByText('If an account exists')).toBeVisible();

  let link = '';
  await expect
    .poll(async () => {
      for (const file of await readdir(OUTBOX_DIR).catch(() => [])) {
        const message = JSON.parse(await readFile(join(OUTBOX_DIR, file), 'utf8')) as {
          email: string;
          link: string;
        };
        if (message.email === email) link = message.link;
      }
      return link;
    })
    .toContain('#token=');

  await other.goto(link);
  await expect(other).toHaveURL(/\/reset-password$/);
  await other.getByLabel('New password', { exact: true }).fill(PASSWORD);
  await other.getByLabel('Repeat new password').fill(PASSWORD);
  await other.getByRole('button', { name: 'Set new password' }).click();
  await expect(other.getByText('Password changed')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await submitLogin(page, email);
  await expect(securityHeading(page)).toBeVisible();
  await other.context().close();
});

test('pages load without breaking the content security policy', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('CSP violation')) violations.push(message.text());
  });
  await signUp(page);
  await page.getByRole('button', { name: 'Enable two-factor authentication' }).click();
  await confirmWithPassword(page);
  await expect(page.getByRole('img', { name: 'Authenticator QR code' })).toBeVisible();
  expect(violations).toEqual([]);
});
