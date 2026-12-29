import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { ARTIFACTS, FOLDER, PUBLIC, artifactAnswers, fixture, longFolder, nestedFolder, openApi, scenarios, views } from './scenarios.mjs';

// What someone who was sent a link does with OpenView: opens things in a tab of their own, goes up a
// folder and back again, tries again after a failure, and keeps what they came for.

const name = (kind) => fixture(kind)['schema:name'];
const path = (kind) => `/${ARTIFACTS[kind].collection}/${ARTIFACTS[kind].uuid}`;
const title = (page) => page.getByRole('heading', { level: 1 });

test('every card is a link to its own address', async ({ page }) => {
  await views['artifact folder'](page);
  for (const kind of Object.keys(ARTIFACTS))
    await expect(page.getByRole('link', { name: name(kind), exact: true })).toHaveAttribute('href', path(kind));
  await expect(page.getByRole('link', { name: 'Assays', exact: true })).toHaveAttribute('href', /^\/folders\/6f0c1e2a-/);
});

test('a folder is titled, described, and leads up to the public folders above it', async ({ page }) => {
  await views['folder within folders'](page);
  await expect(title(page)).toHaveText('Lung');
  await expect(page.locator('.folder-description')).toHaveText('Cells and tissue of the lung.');
  await expect(page.locator('.folder-path')).toHaveText('Public study/Lung');
  await expect(page.locator('.folder-path a')).toHaveCount(1);
  await page.getByRole('link', { name: 'Public study', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/folders/${PUBLIC}$`));
});

test('a folder path from a server that states no identifiers is plain text', async ({ page }) => {
  await openApi(page, { [`/folders/${FOLDER}`]: { ...fixture('folder'), pathInfo: ['/', 'Users', 'Lung'].map((segment) => ({ 'schema:name': segment })) } });
  await page.goto(`/folders/${FOLDER}`);
  await expect(page.locator('.folder-path')).toHaveText('/Users/Lung');
  await expect(page.locator('.folder-path a')).toHaveCount(0);
  await expect(title(page)).toHaveText('Lung');
});

test('a folder of 500 shows them all, and a longer one leads from page to page', async ({ page }) => {
  const queries = await longFolder(page, 1100);
  await page.goto(`/folders/${FOLDER}`);
  await expect(page.locator('.resource')).toHaveCount(500);
  expect(queries).toEqual([{ sort: 'foldersFirst,name', limit: '500' }]);
  await expect(page.locator('.folder-count')).toHaveText('Showing 1–500 of 1,100');
  await expect(page.getByRole('link', { name: 'Previous', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Next', exact: true }).click();
  await expect(page.locator('.folder-count')).toHaveText('Showing 501–1,000 of 1,100');
  await expect(page).toHaveURL(/\?offset=500$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.getByRole('link', { name: 'Next', exact: true }).click();
  await expect(page.locator('.resource')).toHaveCount(100);
  await expect(page.getByRole('link', { name: 'Next', exact: true })).toHaveCount(0);
  await page.goBack();
  await page.getByRole('link', { name: 'Previous', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/folders/${FOLDER}$`));
  await expect(page.locator('.folder-count')).toHaveText('Showing 1–500 of 1,100');
});

test('a folder that fits on one page has no pager', async ({ page }) => {
  await longFolder(page, 500);
  await page.goto(`/folders/${FOLDER}`);
  await expect(page.locator('.folder-count')).toHaveText('Total count: 500');
  await expect(page.locator('.folder-pager')).toHaveCount(0);
});

test('Back and Forward return to where the reader was', async ({ page }) => {
  await longFolder(page, 300, { [path('field')]: fixture('field') });
  await page.goto(`/folders/${FOLDER}`);
  const last = page.getByRole('link', { name: 'Field 300', exact: true });
  await last.scrollIntoViewIfNeeded();
  const left = await page.evaluate(() => scrollY);
  expect(left).toBeGreaterThan(1000);
  await last.click();
  await expect(page.locator('app-artifact-heading h1')).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect(last).toBeInViewport();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(left, -1);
  await page.goForward();
  await expect(page.locator('app-artifact-heading h1')).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

for (const [kind, shown] of [['template', name('template')], ['element', name('element')], ['field', fixture('field')['skos:prefLabel']], ['instance', name('instance')]])
  test(`the ${kind} page names what it shows in its tab and in its one title`, async ({ page }) => {
    await openApi(page, artifactAnswers());
    await page.goto(path(kind));
    await expect(page.locator('app-footer')).toBeVisible();
    await expect(page).toHaveTitle(`${shown} – CEDAR OpenView`);
    await expect(title(page)).toHaveText([shown]);
  });

test('metadata is titled by its own name, above the template it was filled in with', async ({ page }) => {
  const instance = { ...fixture('instance'), 'schema:name': 'Mouse 12, left lung', 'schema:description': 'Collected at week 8.' };
  await openApi(page, artifactAnswers({ [path('instance')]: instance }));
  await page.goto(path('instance'));
  await expect(title(page)).toHaveText(['Mouse 12, left lung']);
  await expect(page.locator('.artifact-template')).toHaveText(`Template: ${name('template')}`);
  await expect(page.locator('.artifact-description')).toHaveText('Collected at week 8.');
  await expect(page.locator('.artifact-provenance span')).toHaveText(['Template version 2.0.0', 'Draft']);
});

test('a template page gives the template\'s description', async ({ page }) => {
  const template = { ...fixture('template'), 'schema:description': 'Everything recorded about one sample.' };
  await openApi(page, artifactAnswers({ [path('template')]: template }));
  await page.goto(path('template'));
  await expect(page.locator('cedar-embeddable-editor').getByText('Everything recorded about one sample.')).toBeVisible();
});

for (const kind of ['element', 'field'])
  test(`the ${kind} page puts its legend below what the legend explains`, async ({ page }) => {
    await scenarios[`${kind}-page`](page);
    const form = await page.locator('cedar-embeddable-editor, cedar-embeddable-field').boundingBox();
    const legend = await page.locator('app-legend .legend').boundingBox();
    expect(legend.y).toBeGreaterThanOrEqual(form.y + form.height);
  });

for (const width of [320, 375, 790, 1280])
  test(`the header takes one line at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await scenarios['folder-page'](page);
    const header = await page.locator('.main__header').boundingBox();
    const logo = await page.locator('.cedar__logo img').boundingBox();
    const link = await page.locator('.button-container a').boundingBox();
    expect(header.height).toBeLessThanOrEqual(50);
    expect(logo.width / logo.height).toBeCloseTo(250 / 40, 0);
    expect(logo.x + logo.width).toBeLessThanOrEqual(link.x + 1);
    expect(link.x + link.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

test('the bare address says what OpenView is, and goes nowhere on its own', async ({ page }) => {
  await scenarios['home-page'](page);
  await expect(page).toHaveTitle('CEDAR OpenView');
  await expect(page.getByRole('link', { name: 'Go to CEDAR', exact: true })).toHaveAttribute('href', 'https://workspace.metadatacenter.org/');
  await expect(page.locator('.home').getByRole('link', { name: 'Read more about OpenView', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
});

for (const address of ['/no-such-page', '/folders', '/template/a8f75474-ca14-4726-a071-acbfa9f8c466', '/templates/1/2'])
  test(`${address} says that it leads nowhere, and stays to be corrected`, async ({ page }) => {
    await openApi(page, {});
    await page.goto(address);
    await expect(title(page)).toHaveText(['Page not found']);
    await expect(page).toHaveTitle('Page not found – CEDAR OpenView');
    // Trying again would lead nowhere again.
    await expect(page.locator('.error-card').locator('a, button')).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(address);
  });

for (const [kind, address] of Object.entries({
  folder: `https://workspace.metadatacenter.org/dashboard?folderId=folders%2F${FOLDER}`,
  instance: `https://workspace.metadatacenter.org/instances/edit/${ARTIFACTS.instance.uuid}`,
  template: `https://designer.metadatacenter.org/templates/edit/${ARTIFACTS.template.uuid}`,
  element: `https://designer.metadatacenter.org/elements/edit/${ARTIFACTS.element.uuid}`,
  field: `https://designer.metadatacenter.org/fields/edit/${ARTIFACTS.field.uuid}`,
}))
  test(`signing in from a ${kind} that is not public opens that ${kind}`, async ({ page }) => {
    const target = kind === 'folder' ? `/folders/${FOLDER}` : path(kind);
    await openApi(page, { [target]: 401 });
    await page.goto(target);
    await expect(page.getByRole('link', { name: 'Sign in to CEDAR', exact: true })).toHaveAttribute('href', address);
  });

for (const kind of ['folder', ...Object.keys(ARTIFACTS)])
  test(`a ${kind} that failed to load can be tried again`, async ({ page }) => {
    const target = kind === 'folder' ? `/folders/${FOLDER}` : path(kind);
    await openApi(page, artifactAnswers({ [`/folders/${FOLDER}`]: nestedFolder() }));
    let failing = true;
    await page.route(`https://open.metadatacenter.org${target}**`, (route) => (failing ? route.fulfill({ status: 503, json: {} }) : route.fallback()));
    await page.goto(target);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.locator('.error-card')).toBeVisible();
    failing = false;
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.locator('.error-card')).toHaveCount(0);
    await expect(page.locator(kind === 'folder' ? '.resource' : 'cedar-embeddable-editor, cedar-embeddable-field').first()).toBeVisible();
    await expect(page).not.toHaveTitle(/could not be loaded/);
  });

for (const kind of ['template', 'field', 'instance'])
  test(`a ${kind} page whose editor failed to download can be tried again`, async ({ page }) => {
    await openApi(page, artifactAnswers());
    const bundle = '**/cedar-embeddable-editor.host-fonts.js';
    await page.route(bundle, (route) => route.abort());
    await page.goto(path(kind));
    await expect(page.locator('.error-card').getByRole('heading')).toContainText('could not be loaded');
    await page.unroute(bundle);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.locator('cedar-embeddable-editor, cedar-embeddable-field')).toBeVisible();
    await expect(page.locator('.error-card')).toHaveCount(0);
  });

test('a value constraint is previewed from its folder, and closes back to its card', async ({ page }) => {
  await views['value constraint preview'](page);
  const dialog = page.locator('dialog.artifact-preview');
  await expect(dialog.getByRole('heading', { level: 2 }).first()).toHaveText(name('value-constraint'));
  await expect(dialog.getByRole('button', { name: 'Close preview' })).toBeFocused();
  // It is not a form, so there is nothing to try, and the page itself is where its files are.
  await expect(dialog.getByRole('button', { name: /Try out|Download/ })).toHaveCount(0);
  // Escape closes a tooltip before it closes the dialog, and the preview button's own is still fading.
  await expect(page.locator('.mat-mdc-tooltip')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Preview / })).toBeFocused();
});

test('a value constraint is saved under its own name', async ({ page }) => {
  await scenarios['value-constraint-page'](page);
  for (const [item, extension] of [['Download JSON', 'json'], ['Download YAML', 'yaml']]) {
    await page.locator('.vc-download-trigger').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: item, exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(new RegExp(`-value-constraint\\.${extension}$`));
    if (extension === 'json') expect(JSON.parse(readFileSync(await download.path(), 'utf8'))).toEqual(fixture('value-constraint'));
  }
});

test('the next page of terms begins at its beginning', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 600 });
  await views['value-constraint expansion preview'](page);
  const next = page.locator('.vc-expansion-next');
  await next.scrollIntoViewIfNeeded();
  await next.click();
  await expect(page.locator('.vc-expansion-range')).toBeFocused();
  await expect(page.locator('.vc-expansion-range')).toBeInViewport();
});
