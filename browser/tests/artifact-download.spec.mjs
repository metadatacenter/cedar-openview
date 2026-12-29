import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { fixture, scenarios } from './scenarios.mjs';

// An element or field page saves the stored artifact. The editor draws an element as a transient
// template with an identifier of its own, so a file naming that template would be the wrong document.

async function save(page, name) {
  await page.locator('.download-trigger').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name, exact: true }).click(),
  ]);
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') };
}

for (const { kind, file, yaml } of [
  { kind: 'element', file: 'Preparation-instrument-element', yaml: /^type: element\n/ },
  { kind: 'field', file: 'lab_id-field', yaml: /^type: text-field\n/ },
]) {
  test(`the ${kind} page saves the stored ${kind} in each format`, async ({ page }) => {
    await scenarios[`${kind}-page`](page);
    const stored = fixture(kind);

    const json = await save(page, 'Download JSON Schema');
    expect(json.name).toBe(`${file}.json`);
    expect(JSON.parse(json.text)).toEqual(stored);

    const full = await save(page, 'Download YAML');
    expect(full.name).toBe(`${file}.yaml`);
    expect(full.text).toMatch(yaml);
    expect(full.text).toContain(stored['@id']);
    expect(full.text).not.toContain('urn:cedar:openview');

    const compact = await save(page, 'Download compact YAML');
    expect(compact.name).toBe(`${file}-compact.yaml`);
    expect(compact.text).toMatch(yaml);
    expect(compact.text.length).toBeLessThan(full.text.length);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

for (const kind of ['element', 'field']) {
  test(`a YAML failure on a narrow ${kind} page leaves the download button clear of the alert`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await scenarios[`${kind}-page`](page);
    const button = page.locator('.download-trigger');
    const alert = page.locator('.download-error');
    await expect(alert).toHaveCount(0);
    // Restoring focus can scroll the page. Compare the button with its own row.
    const inset = () => button.evaluate(node =>
      node.parentElement.getBoundingClientRect().right - node.getBoundingClientRect().right);
    const original = await inset();

    // The first YAML request loads its writer on demand. Fail that import after the page has drawn.
    await button.click();
    await page.route('**/*.js', route => route.abort());
    await page.getByRole('menuitem', { name: 'Download YAML', exact: true }).click();
    await expect(alert).toBeVisible();
    await page.unroute('**/*.js');
    const message = await alert.boundingBox();
    expect(message.x + message.width).toBeLessThanOrEqual((await button.boundingBox()).x);

    const json = await save(page, 'Download JSON Schema');
    expect(JSON.parse(json.text)).toEqual(fixture(kind));
    await expect(alert).toHaveCount(0);
    expect(await inset()).toBe(original);
  });
}

for (const width of [375, 1000])
  test(`the download button stands clear of the form at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await scenarios['element-page'](page);
    const button = await page.locator('.download-trigger').boundingBox();
    const expansion = await page.locator('.expand-trigger').all();
    expect(expansion).toHaveLength(2);
    for (const other of expansion) {
      const box = await other.boundingBox();
      expect(button.x + button.width).toBeLessThanOrEqual(box.x);
      expect(Math.abs(button.y + button.height / 2 - box.y - box.height / 2)).toBeLessThanOrEqual(2);
    }
  });
