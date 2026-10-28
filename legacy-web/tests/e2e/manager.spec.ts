import { test, expect, type Page } from '@playwright/test';
async function login(page: Page) {
  await page.goto('/');
  await page.getByLabel('Nome utente').fill('admin');
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-only');
  await page.getByRole('button', { name: 'Accedi al workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Il tuo workspace.' })).toBeVisible();
}
test('flusso reale: consenso HTTP, connessione, CRUD, filtri, allegati, import ed export', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  await page.getByRole('button', { name: 'Connessioni', exact: true }).click();
  await page.getByRole('button', { name: 'Nuova connessione', exact: true }).first().click();
  await page.getByLabel('Nome connessione').fill('Istanza E2E');
  await page.getByLabel('URL dell’istanza').fill('http://127.0.0.1:48771');
  await page.getByLabel('API Token', { exact: true }).fill('e2e-token-only');
  await page.getByRole('button', { name: 'Salva connessione' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Questa connessione utilizza HTTP' }),
  ).toBeVisible();
  await page.getByLabel('Consenti connessioni HTTP non sicure').check();
  await expect(
    page.getByText('Attenzione: la connessione HTTP non utilizza cifratura TLS.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Salva connessione' }).click();
  await expect(page.getByRole('heading', { name: 'Istanza E2E' })).toBeVisible();
  await page.getByRole('button', { name: 'Connetti', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Connessione non cifrata' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Esplora dati', exact: true }).click();
  await page.getByRole('combobox', { name: 'Base', exact: true }).selectOption('pbase');
  await page.getByRole('combobox', { name: 'Tabella', exact: true }).selectOption('mtable');
  await expect(page.getByRole('table', { name: 'Progetti' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alfa', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pagina successiva' }).click();
  await expect(page.getByRole('button', { name: 'Gamma', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Prima pagina' }).click();
  await page.getByLabel('Cerca nei record').fill('Alfa');
  await expect(page.getByRole('button', { name: 'Beta', exact: true })).not.toBeVisible();
  await page.getByLabel('Cerca nei record').fill('');
  await expect(page.getByRole('button', { name: 'Beta', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Filtri', exact: true }).click();
  await page.getByRole('button', { name: 'Aggiungi condizione' }).click();
  await page.getByLabel('Campo filtro', { exact: true }).selectOption('Titolo');
  await page.getByLabel('Valore filtro').fill('Alfa');
  await page.getByRole('button', { name: 'Applica filtri' }).click();
  await expect(page.getByRole('button', { name: 'Beta', exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: /^Filtri/ }).click();
  await page.getByRole('button', { name: 'Ripristina', exact: true }).click();
  await page.getByRole('button', { name: 'Applica filtri' }).click();
  await expect(page.getByRole('button', { name: 'Beta', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo record' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#field-ctitle').fill('Creato E2E');
  await dialog.locator('#field-cnumber').fill('42');
  await dialog.getByRole('button', { name: 'Salva record' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'Pagina successiva' }).click();
  await expect(page.getByRole('button', { name: 'Creato E2E', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Creato E2E', exact: true }).click();
  await page.locator('.inline-editor input').fill('Modificato E2E');
  await page.getByRole('button', { name: 'Salva cella' }).click();
  await expect(page.getByRole('button', { name: 'Modificato E2E', exact: true })).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Elimina record 4', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Modificato E2E', exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: 'Prima pagina' }).click();
  await page.getByRole('button', { name: 'Apri record 1', exact: true }).click();
  await page
    .getByRole('dialog')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'upload.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('test upload'),
    });
  await expect(
    page.getByRole('dialog').locator('.attachment-item').filter({ hasText: 'upload.txt' }),
  ).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla', exact: true }).click();
  await page.getByRole('button', { name: 'Importa', exact: true }).click();
  await page
    .getByRole('dialog')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'import.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Titolo,Numero\nDa CSV,55'),
    });
  await expect(page.getByText('1 righe lette.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Valida e continua' }).click();
  await page.getByRole('button', { name: 'Conferma importazione' }).click();
  await expect(page.getByText('Importazione terminata')).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Chiudi', exact: true })
    .last()
    .click();
  await page.getByText('Esporta', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Esporta CSV' }).click();
  expect((await download).suggestedFilename()).toBe('export.csv');
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await expect(page.locator('.gallery-grid')).toBeVisible();
  await page.getByRole('button', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-board')).toBeVisible();
  await page.getByRole('button', { name: 'Calendario', exact: true }).click();
  await expect(page.locator('.calendar-grid')).toBeVisible();
  await page.getByRole('button', { name: 'Cambia tema' }).click();
  await expect(page.locator('html')).toHaveClass('dark');
  await page.screenshot({ path: 'test-results/workspace-desktop.png', fullPage: true });
  expect(errors).toEqual([]);
});
test('layout mobile e sessione protetta', async ({ page, request }) => {
  expect((await request.get('/api/connections')).status()).toBe(401);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await expect(page.getByRole('button', { name: 'Apri navigazione' })).toBeVisible();
  await page.getByRole('button', { name: 'Apri navigazione' }).click();
  await page.getByRole('button', { name: 'Impostazioni', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Impostazioni', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/workspace-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Esci', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Accedi al workspace' })).toBeVisible();
});
