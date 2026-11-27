// Label-scan gate. Run after a build:  npm run build && npm run verify:scan
//
// The scan is native-only: the text comes from LabelScanPlugin.swift, which no
// browser has. What CAN be checked here is everything after the text arrives —
// the part most likely to be broken by a later edit to the tin form:
//
//   the label's product lands on the form, with its weight and the catalog link
//   it is applied unasked ONLY on a new tin nobody has typed into
//   Undo puts the form back exactly
//   a maker-only reading offers that maker's products, and picking one fills it
//   an unreadable photo says so and changes nothing
//   a reading of a photo that has since been removed never lands
//   the saved tin carries the catalog link (the link a hand-made tin could not get)
//   on the web none of it renders
//
// How native is faked: Capacitor reads `window.CapacitorCustomPlatform` for the
// platform and `window.Capacitor.PluginHeaders` / `nativePromise` for plugin
// calls, so an init script that sets those makes the built app take its native
// branches and routes LabelScan.recognize to a stub. No test hook exists in
// src/ — this is the same seam the phone's own bridge uses. Every other plugin
// has no header here and rejects, as on a shell that lacks it.
//
// NOT covered, by construction: whether the phone reads a real tin. That was
// measured once on macOS against mock labels (see LabelScanPlugin.swift) and
// needs a real device and real tins.
//
// Exits 1 with a listing on any failure, 2 if the build is missing.

import { chromium } from '@playwright/test';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const BUILD = resolve(process.env.SCAN_BUILD ?? 'build'); // override to test the gate itself
const PORT = Number(process.env.SCAN_PORT ?? 4319);

if (!existsSync(join(BUILD, 'index.html'))) {
	console.error(`verify-label-scan: no build at ${BUILD} — run \`npm run build\` first.`);
	process.exit(2);
}

const MIME = {
	'.html': 'text/html',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
	'.woff': 'font/woff',
	'.webmanifest': 'application/manifest+json'
};
const server = http.createServer(async (req, resp) => {
	const p = decodeURIComponent((req.url || '/').split('?')[0]);
	let file = join(BUILD, p === '/' ? 'index.html' : p);
	if (!existsSync(file) || !extname(file)) file = join(BUILD, 'index.html');
	const ext = extname(file);
	resp.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
	resp.end(await readFile(file));
});
await new Promise((ok) => server.listen(PORT, ok));
const U = `http://localhost:${PORT}`;

// A real (1×1) PNG: the form downscales the photo through a canvas before it
// asks for the text, so the file has to decode.
const PHOTO = {
	name: 'tin.png',
	mimeType: 'image/png',
	buffer: Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
		'base64'
	)
};

const failures = [];
const passed = [];
function check(name, ok, detail = '') {
	if (ok) passed.push(name);
	else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
}

const browser = await chromium.launch();

/** A fresh, empty app on /tins/new. `lines` is what the stubbed recogniser
 *  returns; `native: false` leaves the app on the web. `delay` holds the answer
 *  back, for the stale-reading case. */
async function open({ lines = [], native = true, delay = 0, path = '/tins/new' } = {}) {
	const ctx = await browser.newContext({
		viewport: { width: 393, height: 852 },
		serviceWorkers: 'block'
	});
	if (native) {
		await ctx.addInitScript(
			({ lines, delay }) => {
				window.CapacitorCustomPlatform = { name: 'ios' };
				window.__scanCalls = 0;
				window.Capacitor = {
					PluginHeaders: [
						{ name: 'LabelScan', methods: [{ name: 'recognize', rtype: 'promise' }] }
					],
					nativePromise: (plugin, method, options) => {
						if (plugin !== 'LabelScan' || method !== 'recognize')
							return Promise.reject(new Error(`${plugin}.${method} not stubbed`));
						window.__scanCalls++;
						window.__scanImage = options?.image;
						return new Promise((ok) => setTimeout(() => ok({ lines }), delay));
					}
				};
			},
			{ lines, delay }
		);
	}
	const page = await ctx.newPage();
	await page.goto(`${U}${path}`, { waitUntil: 'networkidle' });
	await page.waitForSelector('text=Add a tin');
	return { ctx, page };
}

const nameOf = (page) => page.locator('input[placeholder="Eiju"]').inputValue();
const makerOf = (page) => page.locator('input[placeholder="Marukyu Kōyamaen"]').inputValue();
const attach = (page) => page.locator('input[type="file"]').setInputFiles(PHOTO);
const card = (page) => page.locator('.scan-card');

async function savedTins(page) {
	return page.evaluate(async () => {
		const db = await new Promise((ok, err) => {
			const r = indexedDB.open('chawan');
			r.onsuccess = () => ok(r.result);
			r.onerror = () => err(r.error);
		});
		const rows = await new Promise((ok, err) => {
			const r = db.transaction('tins').objectStore('tins').getAll();
			r.onsuccess = () => ok(r.result);
			r.onerror = () => err(r.error);
		});
		db.close();
		return rows;
	});
}

const EIJU = ['丸久小山園', '永寿', '抹茶 内容量 40g 賞味期限 2027.03.15'];

// ── 1. A confident reading fills an untouched new tin, and saves with the link ──
{
	const { ctx, page } = await open({ lines: EIJU });
	check(
		'the scan offer is shown before any photo',
		await page.getByText('Scan the tin').isVisible()
	);
	await attach(page);
	await card(page)
		.getByText('Filled from the label')
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	check(
		'a confident reading is applied',
		(await nameOf(page)) === 'Eiju',
		`name="${await nameOf(page)}"`
	);
	check('the maker comes from the catalog', (await makerOf(page)) === 'Marukyu Kōyamaen');
	const text = await card(page)
		.innerText()
		.catch(() => '');
	check('the card names the product and its kanji', /Eiju/.test(text) && /永寿/.test(text), text);
	check('the card shows the weight read off the label', /40 g/.test(text), text);
	const image = await page.evaluate(() => window.__scanImage);
	check(
		'the recogniser was handed the photo as a data URL',
		typeof image === 'string' && image.startsWith('data:image/jpeg;base64,'),
		String(image).slice(0, 40)
	);

	// Undo restores the form, and the reading stays on offer.
	await card(page).getByRole('button', { name: 'Undo' }).click();
	check('Undo empties the name again', (await nameOf(page)) === '');
	check('Undo empties the maker again', (await makerOf(page)) === '');
	check(
		'after Undo the reading is still on offer',
		await card(page).getByRole('button', { name: 'Use this' }).isVisible()
	);
	await card(page).getByRole('button', { name: 'Use this' }).click();
	check('Use this applies it again', (await nameOf(page)) === 'Eiju');

	await page.getByRole('button', { name: 'Save tin' }).click();
	await page.waitForURL(`${U}/tins`, { timeout: 5000 }).catch(() => {});
	const tins = await savedTins(page);
	const tin = tins[0];
	check('one tin was saved', tins.length === 1, `${tins.length} tins`);
	check(
		'the saved tin is linked to the catalog',
		tin?.catalogId === 'mk-eiju',
		`catalogId=${tin?.catalogId}`
	);
	check(
		'the saved tin has the label weight',
		tin?.weightGrams === 40,
		`weightGrams=${tin?.weightGrams}`
	);
	check(
		'the saved tin has the catalog grade and region',
		tin?.grade === 'ceremonial' && tin?.region === 'uji'
	);
	await ctx.close();
}

// ── 2. After Undo and no re-apply, the tin saves WITHOUT the link ────────────────
{
	const { ctx, page } = await open({ lines: EIJU });
	await attach(page);
	await card(page).getByRole('button', { name: 'Undo' }).click();
	await page.locator('input[placeholder="Eiju"]').fill('House blend');
	await page.getByRole('button', { name: 'Save tin' }).click();
	await page.waitForURL(`${U}/tins`, { timeout: 5000 }).catch(() => {});
	const [tin] = await savedTins(page);
	check(
		'an undone reading leaves no catalog link',
		tin && tin.catalogId === undefined,
		`catalogId=${tin?.catalogId}`
	);
	check(
		'an undone reading leaves the default weight',
		tin?.weightGrams === 30,
		`weightGrams=${tin?.weightGrams}`
	);
	await ctx.close();
}

// ── 3. A form already begun is never overwritten unasked ─────────────────────────
{
	const { ctx, page } = await open({ lines: EIJU });
	await page.locator('input[placeholder="Eiju"]').fill('My own name');
	await attach(page);
	await card(page)
		.getByText('The label reads')
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	check(
		'typed text survives a scan',
		(await nameOf(page)) === 'My own name',
		`name="${await nameOf(page)}"`
	);
	check(
		'the reading is offered instead',
		await card(page).getByRole('button', { name: 'Use this' }).isVisible()
	);
	await card(page).getByRole('button', { name: 'Use this' }).click();
	check('Use this replaces it on request', (await nameOf(page)) === 'Eiju');
	await card(page).getByRole('button', { name: 'Undo' }).click();
	check('and Undo brings the typed text back', (await nameOf(page)) === 'My own name');
	await ctx.close();
}

// ── 4. Maker only: offer that maker's products ───────────────────────────────────
{
	const { ctx, page } = await open({ lines: ['一保堂茶舖', '抹茶', '40g'] });
	await attach(page);
	await card(page)
		.getByText('Which one is it?')
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	check(
		'the maker is filled in',
		(await makerOf(page)) === 'Ippodo',
		`maker="${await makerOf(page)}"`
	);
	check('the name is left for the choice', (await nameOf(page)) === '');
	const chips = await card(page).locator('button', { hasText: 'Sayaka' }).count();
	check("the maker's products are offered", chips === 1);
	check(
		'no other maker is offered',
		(await card(page).locator('button', { hasText: 'Eiju' }).count()) === 0
	);
	await card(page).locator('button', { hasText: 'Sayaka' }).click();
	check('picking one fills the form', (await nameOf(page)) === 'Sayaka');
	await card(page).getByRole('button', { name: 'Undo' }).click();
	check(
		'Undo goes back past the maker to the empty form',
		(await nameOf(page)) === '' && (await makerOf(page)) === ''
	);
	await ctx.close();
}

// ── 5. Nothing readable: say so, change nothing, keep the photo ──────────────────
{
	const { ctx, page } = await open({ lines: [] });
	await attach(page);
	await card(page)
		.getByText('Nothing on it could be read')
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	check(
		'an unreadable photo says so',
		await card(page).getByText('Nothing on it could be read').isVisible()
	);
	check('and fills nothing', (await nameOf(page)) === '' && (await makerOf(page)) === '');
	check('the photo is still attached', await page.locator('img[alt="Tin photo"]').isVisible());
	await card(page).getByRole('button', { name: 'Dismiss' }).click();
	check('Dismiss removes the card', (await card(page).count()) === 0);
	check(
		'the photo can be read again from its own control',
		await page.getByRole('button', { name: 'Read the label' }).isVisible()
	);
	await ctx.close();
}

// ── 6. A reading that arrives after its photo was removed never lands ────────────
{
	const { ctx, page } = await open({ lines: EIJU, delay: 800 });
	await attach(page);
	await card(page)
		.getByText('Reading the label')
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	await page.getByRole('button', { name: 'Remove photo' }).click();
	await page.waitForTimeout(1300);
	check(
		'a stale reading does not fill the form',
		(await nameOf(page)) === '',
		`name="${await nameOf(page)}"`
	);
	check('a stale reading shows no card', (await card(page).count()) === 0);
	await ctx.close();
}

// ── 7. On the web the photo is just a photo ──────────────────────────────────────
{
	const { ctx, page } = await open({ lines: EIJU, native: false });
	check('the web has no scan offer', (await page.getByText('Scan the tin').count()) === 0);
	await attach(page);
	await page
		.locator('img[alt="Tin photo"]')
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	await page.waitForTimeout(300);
	check('the web shows no scan card', (await card(page).count()) === 0);
	check(
		'the web has no read-the-label control',
		(await page.getByRole('button', { name: 'Read the label' }).count()) === 0
	);
	check('and the form is untouched', (await nameOf(page)) === '');
	await ctx.close();
}

// ── 8. A tin the catalog does not know: its own printed name, one tap ────────────
{
	const { ctx, page } = await open({ lines: ['山政小山園', '小倉山', '八女抹茶', '内容量 30g'] });
	await attach(page);
	await card(page)
		.getByText("Use the label's own words")
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	check('an unknown maker is not filled in as a known one', (await makerOf(page)) === '');
	check(
		'the printed name is offered',
		(await card(page).getByRole('button', { name: '小倉山' }).count()) === 1
	);
	await card(page).getByRole('button', { name: '小倉山' }).click();
	check(
		'tapping it becomes the name',
		(await nameOf(page)) === '小倉山',
		`name="${await nameOf(page)}"`
	);
	await page.getByRole('button', { name: 'Save tin' }).click();
	await page.waitForURL(`${U}/tins`, { timeout: 5000 }).catch(() => {});
	const [tin] = await savedTins(page);
	check('the tin saves under its printed name', tin?.name === '小倉山', `name=${tin?.name}`);
	check('with no catalog link', tin && tin.catalogId === undefined, `catalogId=${tin?.catalogId}`);
	check('with the region the label named', tin?.region === 'yame', `region=${tin?.region}`);
	check(
		'and the weight the label gave',
		tin?.weightGrams === 30,
		`weightGrams=${tin?.weightGrams}`
	);
	await ctx.close();
}

// ── 8b. A printed name replaces a catalog product, link and all ──────────────────
{
	// Arrived from the catalog's "Add to inventory": the form is already Eiju.
	const { ctx, page } = await open({
		lines: ['山政小山園', '小倉山', '内容量 30g'],
		path: '/tins/new?catalogId=mk-eiju'
	});
	check('the catalog prefill is in place', (await nameOf(page)) === 'Eiju');
	await attach(page);
	await card(page)
		.getByRole('button', { name: '小倉山' })
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	check('a prefilled form is not overwritten unasked', (await nameOf(page)) === 'Eiju');
	await card(page).getByRole('button', { name: '小倉山' }).click();
	await page.getByRole('button', { name: 'Save tin' }).click();
	await page.waitForURL(`${U}/tins`, { timeout: 5000 }).catch(() => {});
	const [tin] = await savedTins(page);
	check('the tin takes the printed name', tin?.name === '小倉山', `name=${tin?.name}`);
	check(
		'and drops the link to the product it is not',
		tin && tin.catalogId === undefined,
		`catalogId=${tin?.catalogId}`
	);
	await ctx.close();
}

// ── 8c. One character misread: offered as probable, never filled in unasked ──────
{
	// Live Text's real transcript of Ippodo's own photo of 雲門の昔: 門 read as 限.
	const { ctx, page } = await open({
		lines: ['MMON', 'Matcha', '坐忘斎宗匠御好', '雲限の昔', '抹', 'NetWt 20g 9.7oz', 'IPPODO TEA']
	});
	await attach(page);
	await card(page)
		.getByText('Probably')
		.waitFor({ timeout: 5000 })
		.catch(() => {});
	const text = await card(page)
		.innerText()
		.catch(() => '');
	check(
		'a near miss is offered as probable',
		/Probably/i.test(text) && /Ummon no Mukashi/.test(text),
		text
	);
	check(
		'and is not filled in unasked',
		(await nameOf(page)) === '' && (await makerOf(page)) === ''
	);
	await card(page).getByRole('button', { name: 'Use this' }).click();
	check('Use this takes it', (await nameOf(page)) === 'Ummon no Mukashi');
	await page.getByRole('button', { name: 'Save tin' }).click();
	await page.waitForURL(`${U}/tins`, { timeout: 5000 }).catch(() => {});
	const [tin] = await savedTins(page);
	check(
		'and it saves linked, with the weight the label gave',
		tin?.catalogId === 'ip-ummon-no-mukashi' && tin?.weightGrams === 20,
		`catalogId=${tin?.catalogId} weightGrams=${tin?.weightGrams}`
	);
	await ctx.close();
}

// ── 9. The photo is read from a larger copy than the one that is stored ──────────
{
	const { ctx, page } = await open({ lines: EIJU });
	// 3000×2000: the stored copy is capped at 1280, the reading copy at 2048.
	const big = await page.evaluate(async () => {
		const c = document.createElement('canvas');
		c.width = 3000;
		c.height = 2000;
		c.getContext('2d').fillRect(0, 0, 3000, 2000);
		const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
		return Array.from(new Uint8Array(await blob.arrayBuffer()));
	});
	await page
		.locator('input[type="file"]')
		.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(big) });
	await card(page)
		.getByText('Filled from the label')
		.waitFor({ timeout: 8000 })
		.catch(() => {});
	const size = await page.evaluate(async () => {
		const img = new Image();
		img.src = window.__scanImage;
		await img.decode();
		return [img.naturalWidth, img.naturalHeight];
	});
	check('the reading copy is 2048 on its long edge', size[0] === 2048, `${size[0]}×${size[1]}`);
	await ctx.close();
}

await browser.close();
server.close();

const line = '-'.repeat(52);
console.log(`\nLabel scan — ${passed.length} passed, ${failures.length} failed\n${line}`);
for (const p of passed) console.log(`  ✓ ${p}`);
if (failures.length) {
	console.log('');
	for (const f of failures) console.log(`  ✗ ${f}`);
	console.log(`\n${line}\nFAILED`);
	process.exit(1);
}
console.log(`${line}\nOK`);
