// Journey gate. Run after a build:  npm run build && npm run verify:flows
//
// The other gates each watch one thing (layout on a foldable, the label scan,
// the CSS floor). This one uses the app the way a person does, start to finish,
// and checks the result in the database as well as on the screen:
//
//   first run      begin a session → no tins → add one → land back in the session
//   the log        save, edit onto another tin, delete, restore — and the grams
//                  each tin holds after every step
//   a cafe bowl    what Save needs, and that it says so
//   the catalog    product → inventory → linked; a hand-typed tin offered its link
//   time           a bowl cannot be dated in the future
//   awkward input  one very long word does not push a page sideways
//   fingers        the rating can be hit; a held stepper runs
//   backup         download, wipe, restore: everything back, settings included
//   dead ends      every bad address says so and offers a way out
//
// Each check below failed, or would have, before the 2026-11-27 polish pass —
// the comments say which. It was mutation-tested then; if you change it, break
// the app on purpose and watch it fail.
//
// Exits 1 with a listing on any failure, 2 if the build is missing.

import { chromium } from '@playwright/test';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const BUILD = resolve(process.env.FLOWS_BUILD ?? 'build'); // override to test the gate itself
const PORT = Number(process.env.FLOWS_PORT ?? 4321);

if (!existsSync(join(BUILD, 'index.html'))) {
	console.error(`verify-flows: no build at ${BUILD} — run \`npm run build\` first.`);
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

const failures = [];
const passed = [];
function check(name, ok, detail = '') {
	if (ok) passed.push(name);
	else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
}

const browser = await chromium.launch();

/** A fresh, empty app in a phone-sized window. Returns helpers bound to it. */
async function app({ width = 393, height = 852 } = {}) {
	const ctx = await browser.newContext({
		viewport: { width, height },
		serviceWorkers: 'block',
		acceptDownloads: true
	});
	const page = await ctx.newPage();
	page.setDefaultTimeout(6000);
	const errors = [];
	page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
	const settle = (ms = 450) => page.waitForTimeout(ms);
	const go = async (path) => {
		await page.goto(U + path, { waitUntil: 'networkidle' });
		await settle(300);
	};
	const text = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
	const rows = (store) =>
		page.evaluate(async (store) => {
			const db = await new Promise((ok, err) => {
				const r = indexedDB.open('chawan');
				r.onsuccess = () => ok(r.result);
				r.onerror = () => err(r.error);
			});
			const out = await new Promise((ok, err) => {
				const r = db.transaction(store).objectStore(store).getAll();
				r.onsuccess = () => ok(r.result);
				r.onerror = () => err(r.error);
			});
			db.close();
			return out;
		}, store);
	const nameField = page.locator('input[placeholder="Eiju"]');
	const makerField = page.locator('input[placeholder="Marukyu Kōyamaen"]');
	const addTin = async (name, maker, path = '/tins/new') => {
		await go(path);
		await nameField.fill(name);
		await makerField.fill(maker);
		await page.getByRole('button', { name: 'Save tin' }).click();
		await settle();
	};
	/** "Sayaka 28/30g" → 28, read off the Tins list. */
	const left = async (name) => {
		await go('/tins');
		const row = await page.getByRole('link', { name: `Open ${name}` }).innerText();
		return Number(row.match(/(\d+)\/\d+g/)?.[1]);
	};
	const sideways = () =>
		page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
	const path = () => page.url().replace(U, '');
	/** Tap a stepper button up to `times`, stopping when it reaches its limit
	 *  (the buttons mark themselves aria-disabled there). */
	const step = async (name, times) => {
		const button = page.getByRole('button', { name });
		for (let i = 0; i < times; i++) {
			if ((await button.getAttribute('aria-disabled')) === 'true') return;
			await button.click();
		}
	};
	return {
		step,
		ctx,
		page,
		errors,
		settle,
		go,
		text,
		rows,
		nameField,
		makerField,
		addTin,
		left,
		sideways,
		path
	};
}

/** Run one journey; a thrown error is a failure of that journey, not of the gate. */
async function journey(name, fn, size) {
	const a = await app(size);
	try {
		await fn(a);
	} catch (e) {
		failures.push(`${name}: stopped — ${String(e).split('\n')[0].slice(0, 160)} (at ${a.path()})`);
	}
	check(`${name}: no script errors`, a.errors.length === 0, a.errors.join(' | '));
	await a.ctx.close();
}

// ── First run ────────────────────────────────────────────────────────────────
await journey(
	'first run',
	async ({ page, go, settle, text, rows, nameField, makerField, path }) => {
		await go('/');
		await page.getByRole('link', { name: /begin a session/i }).click();
		await settle();
		await page.getByRole('link', { name: 'Log a personal session' }).click();
		await settle();
		check('with no tins the form says so', /No tins yet/.test(await text()));
		// With no tin there is no history to open.
		check(
			'and offers no History',
			(await page.getByRole('button', { name: 'History' }).count()) === 0
		);
		await page.getByRole('link', { name: /add a tin/i }).click();
		await settle();
		await nameField.fill('Eiju');
		await makerField.fill('Marukyu Kōyamaen');
		await page.getByRole('button', { name: 'Save tin' }).click();
		await settle();
		// Before: saving the tin ended on the Tins list, the session forgotten.
		check(
			'saving the first tin returns to the session',
			path().startsWith('/sessions/new/personal'),
			path()
		);
		check('with that tin selected', /TIN Eiju/i.test(await text()), (await text()).slice(0, 120));
		await page.getByRole('button', { name: '4 of 5', exact: true }).click();
		await page.locator('textarea').fill('Sweet, soft foam.');
		await page.getByRole('button', { name: 'Save session' }).click();
		await settle(700);
		const [s] = await rows('sessions');
		check(
			'the bowl is saved as entered',
			s?.rating === 4 && s?.notes === 'Sweet, soft foam.' && s?.powderGrams === 2
		);
		check(
			'Today shows it',
			/LAST · JUST NOW Eiju/i.test(await text()),
			(await text()).slice(0, 120)
		);
		// Before: the card looked tappable and was not.
		await page.locator(`main a[href="/sessions/${s.id}"]`).click();
		await settle();
		check("Today's last bowl opens that bowl", path() === `/sessions/${s.id}`, path());
	}
);

// ── The log: every step moves the right grams ────────────────────────────────
await journey('the log', async ({ page, go, settle, text, rows, addTin, left, step }) => {
	await addTin('Eiju', 'Marukyu Kōyamaen');
	await addTin('Sayaka', 'Ippodo');
	await go('/sessions/new/personal'); // defaults to the most recent tin: Sayaka
	await page.getByRole('button', { name: 'Save session' }).click();
	await settle(700);
	const sid = (await rows('sessions'))[0].id;
	check(
		'a bowl takes its grams from its tin',
		(await left('Sayaka')) === 28 && (await left('Eiju')) === 30
	);

	await go(`/sessions/${sid}/edit`);
	await page.getByRole('button', { name: 'Change tin' }).click();
	await settle();
	await page.getByRole('button', { name: /^Eiju/ }).click();
	await settle();
	await step('Increase powder', 10);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await settle(700);
	check(
		'editing onto another tin moves the grams',
		(await left('Sayaka')) === 30 && (await left('Eiju')) === 27
	);

	await go(`/sessions/${sid}/edit`);
	await page.getByRole('button', { name: 'Delete session' }).click();
	await settle();
	await page.locator('.confirm-sheet button', { hasText: /delete/i }).click();
	await settle(700);
	check('deleting gives them back', (await left('Eiju')) === 30);
	await go('/settings');
	// Before: "Usucha · Nov 27" — nothing to tell two deleted bowls apart.
	check(
		'Recently deleted names the tin',
		/Usucha · Eiju ·/.test(await text()),
		(await text()).match(/RECENTLY DELETED.{0,160}/i)?.[0]
	);
	await page.getByRole('button', { name: 'Restore', exact: true }).click();
	await settle(600);
	check('restoring takes them again', (await left('Eiju')) === 27);
	check(
		'and the bowl is back in the log',
		(await rows('sessions')).filter((s) => !s.deletedAt).length === 1
	);

	await go('/sessions/new/personal');
	await step('Increase powder', 90);
	check(
		'the powder stepper stops at its limit',
		/POWDER − 10\.0 g/.test(await text()),
		(await text()).match(/POWDER.{0,20}/)?.[0]
	);
});

// ── A tin that cannot cover the bowl; an emptied tin; all archived ───────────
await journey('running out', async ({ page, go, settle, text, rows, addTin, step }) => {
	await addTin('Small', 'Maker');
	const tin = (await rows('tins'))[0];
	await go(`/tins/${tin.id}/edit`);
	await step('Decrease weight', 8);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await settle();
	check('a tin can be as small as 5g', (await rows('tins'))[0].weightGrams === 5);
	await go('/sessions/new/personal');
	await step('Increase powder', 40); // 6.0g from a 5g tin
	// Before: "After this bowl: 0g" — no word that the tin could not cover it.
	check(
		'more powder than the tin holds is pointed out',
		/More than this tin has left/.test(await text())
	);
	await page.getByRole('button', { name: 'Save session' }).click();
	await settle(700);
	await go('/');
	// Before: "~0 bowls left".
	check(
		'an emptied tin reads Empty',
		/0g \/ 5g Empty/.test(await text()),
		(await text()).match(/TIN IN USE.{0,80}/)?.[0]
	);
	await go(`/tins/${tin.id}`);
	await page.getByRole('button', { name: /archive/i }).click();
	await settle(500);
	await go('/sessions/new/personal');
	// Before: "No tins yet." — to someone who has tins, all archived.
	check(
		'with every tin archived it says that',
		/No open tins/.test(await text()),
		(await text()).slice(0, 140)
	);
});

// ── A cafe bowl ──────────────────────────────────────────────────────────────
await journey('a cafe bowl', async ({ page, go, settle, text, rows }) => {
	await go('/sessions/new/cafe');
	const save = page.getByRole('button', { name: 'Save session' });
	check(
		'Save waits for a name, and says so',
		(await save.isDisabled()) && /Name the cafe to save/.test(await text())
	);
	await page.locator('input[placeholder="Stonemill"]').fill('Stonemill');
	check('a name is enough', !(await save.isDisabled()));
	await page.getByRole('radio', { name: 'Latte' }).click();
	await settle(200);
	// Before: Save went grey with nothing to say why.
	check(
		'a latte waits for its milk, and says so',
		(await save.isDisabled()) && /Choose a milk/.test(await text())
	);
	await page.locator('main button', { hasText: 'Oat' }).click();
	await page.locator('input[inputmode="decimal"]').fill('145.5');
	await page.getByRole('button', { name: '3.5 of 5', exact: true }).click();
	await save.click();
	await settle(700);
	const [s] = await rows('sessions');
	check(
		'the cafe bowl is saved as entered',
		s?.kind === 'cafe' && s?.milk === 'oat' && s?.priceCents === 14550 && s?.rating === 3.5,
		JSON.stringify(s)
	);
	await go('/insights');
	check('Insights counts what was spent', /฿145\.50/.test(await text()));
});

// ── The catalog and the link to it ───────────────────────────────────────────
await journey(
	'the catalog',
	async ({ page, go, settle, text, rows, nameField, makerField, path }) => {
		await go('/catalog/ip-sayaka');
		await page.getByRole('link', { name: /add to inventory/i }).click();
		await settle();
		check(
			'a catalog product prefills the tin',
			(await nameField.inputValue()) === 'Sayaka' && (await makerField.inputValue()) === 'Ippodo'
		);
		check('and the form shows the link', /In the catalog as Sayaka 明昔/.test(await text()));
		await page.getByRole('button', { name: 'Save tin' }).click();
		await settle();
		check('the tin is saved linked', (await rows('tins'))[0]?.catalogId === 'ip-sayaka');
		await go('/catalog');
		check('the catalog counts it as tried', /I've tried · 1/.test(await text()));

		// A tin typed by hand. Before: it could never be linked, and nothing said so.
		await go('/tins/new');
		await nameField.fill('Kinrin');
		await makerField.fill('Marukyu Koyamaen');
		check(
			'a typed name the catalog knows is offered its link',
			/The catalog has Kinrin 金輪/.test(await text()),
			(await text()).slice(0, 200)
		);
		await page.getByRole('button', { name: 'Link it' }).click();
		await page.getByRole('button', { name: 'Save tin' }).click();
		await settle();
		check(
			'and saves linked',
			(await rows('tins')).some((t) => t.name === 'Kinrin' && t.catalogId === 'mk-kinrin')
		);
		// Same name, somebody else's tin: no offer.
		await go('/tins/new');
		await nameField.fill('Wako');
		await makerField.fill('A Different Tea Co');
		check(
			'another maker with the same name is not offered it',
			!/The catalog has/.test(await text())
		);
		// From the session form, through the picker, and back.
		await go('/sessions/new/personal');
		await page.getByRole('button', { name: 'Change tin' }).click();
		await settle(300);
		await page.locator('main button', { hasText: 'Browse catalog' }).click();
		await settle();
		await page.locator('main a, main button').filter({ hasText: 'Unkaku' }).first().click();
		await settle();
		await page.getByRole('button', { name: 'Save tin' }).click();
		await settle();
		check(
			'a tin picked from the catalog mid-session returns to it',
			path().startsWith('/sessions/new/personal') && /TIN Unkaku/i.test(await text()),
			path()
		);
		// The chart's overflow list is short until asked.
		await go('/catalog?view=chart');
		// Before: all 45, two screens of chips under a chart of ten dots.
		check('the not-plotted list starts short', /show all \d+/i.test(await text()));
		await page.getByRole('button', { name: /show all/i }).click();
		check('and opens in full on request', /show fewer/i.test(await text()));
	}
);

// ── Time ─────────────────────────────────────────────────────────────────────
await journey('time', async ({ page, go, settle, rows, addTin }) => {
	await addTin('Eiju', 'Marukyu Kōyamaen');
	await go('/sessions/new/personal');
	await page.getByRole('button', { name: 'Edit brew time' }).click();
	await settle(300);
	const field = page.locator('input[type="datetime-local"]');
	await field.fill('2026-01-05T07:15');
	await field.dispatchEvent('change');
	await page.getByRole('button', { name: 'Save session' }).click();
	await settle(700);
	const past = (await rows('sessions'))[0];
	check(
		'a bowl can be logged after the fact',
		new Date(past.brewedAt).getFullYear() === 2026 && new Date(past.brewedAt).getMonth() === 0,
		past.brewedAt
	);

	await go('/sessions/new/personal');
	await page.getByRole('button', { name: 'Edit brew time' }).click();
	await settle(300);
	const next = new Date().getFullYear() + 1;
	await field.evaluate((el, v) => {
		el.value = v; // past the field's own max, as a pasted value would be
		el.dispatchEvent(new Event('change', { bubbles: true }));
	}, `${next}-06-01T07:15`);
	await settle(200);
	await page.getByRole('button', { name: 'Save session' }).click();
	await settle(700);
	const all = await rows('sessions');
	// Before: saved as next June; Today then called it "LAST · JUST NOW".
	check(
		'but not before it is drunk',
		all.every((s) => new Date(s.brewedAt).getTime() <= Date.now() + 1000),
		all.map((s) => s.brewedAt).join(', ')
	);
	await go('/sessions');
	check(
		'a day in another year says which year',
		/\b2026\b/.test(await page.locator('main').innerText()) || new Date().getFullYear() === 2026
	);
});

// ── Awkward input, on a small phone ──────────────────────────────────────────
await journey(
	'awkward input',
	async ({ page, go, settle, rows, addTin, sideways }) => {
		await addTin(
			'Supercalifragilisticexpialidociousceremonialreserve',
			'Averyveryverylongmakernamewithnospacesatallinit'
		);
		const tin = (await rows('tins'))[0];
		check(
			'a long word does not widen the Tins list',
			(await sideways()) === 0,
			`${await sideways()}px`
		);
		await go(`/tins/${tin.id}`);
		// Before: 93px of sideways scroll.
		check('nor the tin page', (await sideways()) === 0, `${await sideways()}px`);
		await go('/sessions/new/personal');
		await page.locator('textarea').fill('x'.repeat(600));
		await page.getByRole('button', { name: 'Save session' }).click();
		await settle(700);
		const sid = (await rows('sessions'))[0].id;
		await go(`/sessions/${sid}`);
		// Before: thousands of pixels.
		check(
			'nor an unbroken note the session page',
			(await sideways()) === 0,
			`${await sideways()}px`
		);
		for (const r of [
			'/',
			'/sessions',
			'/insights',
			'/settings',
			'/catalog',
			'/sessions/new/personal',
			'/sessions/new/cafe',
			'/tins/new'
		]) {
			await go(r);
			check(
				`no sideways scroll on ${r} at 320px`,
				(await sideways()) === 0,
				`${await sideways()}px`
			);
		}
	},
	{ width: 320, height: 568 }
);

// ── Ordinary words stay whole ────────────────────────────────────────────────
// The rule that lets a 40-letter name break (`overflow-wrap: anywhere` on main)
// also lets a flex row squeeze an ordinary word in two if nothing stops it: the
// powder stepper's "2.0" came out as "2." over "0". So, on the smallest phone:
// no short word on any screen is split across lines.
await journey(
	'whole words',
	async ({ page, go, settle, rows, addTin }) => {
		await addTin('Eiju', 'Marukyu Kōyamaen');
		await go('/sessions/new/personal');
		await page.locator('textarea').fill('Sweet and soft, a little grassy at the end.');
		await page.getByRole('button', { name: 'Save session' }).click();
		await settle(700);
		const tin = (await rows('tins'))[0];
		const session = (await rows('sessions'))[0];
		const split = () =>
			page.evaluate(() => {
				const out = [];
				const walker = document.createTreeWalker(
					document.querySelector('main'),
					NodeFilter.SHOW_TEXT
				);
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					if (!node.parentElement?.offsetParent) continue; // not rendered
					for (const m of node.data.matchAll(/[\x21-\x7e]+/g)) {
						if (m[0].length > 18) continue; // a genuinely long word may break
						const range = document.createRange();
						range.setStart(node, m.index);
						range.setEnd(node, m.index + m[0].length);
						const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
						if (lines.size > 1) out.push(m[0]);
					}
				}
				return out;
			});
		for (const r of [
			'/',
			'/sessions',
			`/sessions/${session.id}`,
			`/sessions/${session.id}/edit`,
			'/sessions/new/personal',
			'/sessions/new/cafe',
			'/tins',
			`/tins/${tin.id}`,
			`/tins/${tin.id}/edit`,
			'/tins/new',
			'/catalog',
			'/catalog?view=chart',
			'/catalog/mk-eiju',
			'/insights',
			'/settings'
		]) {
			await go(r);
			const words = await split();
			check(`no word is split on ${r}`, words.length === 0, words.slice(0, 5).join(' '));
		}
	},
	{ width: 320, height: 568 }
);

// ── Fingers ──────────────────────────────────────────────────────────────────
await journey('fingers', async ({ page, go, settle, text, addTin }) => {
	await addTin('Eiju', 'Marukyu Kōyamaen');
	await go('/sessions/new/personal');
	// The personal form explains a greyed-out Save too, not only the cafe form.
	await page.getByRole('radio', { name: 'Latte' }).click();
	await settle(200);
	check(
		'a personal latte waits for its milk, and says so',
		(await page.getByRole('button', { name: 'Save session' }).isDisabled()) &&
			/Choose a milk/.test(await text())
	);
	await page.getByRole('radio', { name: 'Usucha' }).click();
	await settle(200);

	// Coordinates only mean something on screen: bring the control into view first.
	const rating = page.getByRole('button', { name: '3.5 of 5', exact: true });
	await rating.scrollIntoViewIfNeeded();
	const half = await rating.boundingBox();
	// Before: 5 × 10px.
	check(
		'each half of a rating dot can be hit',
		half.width >= 16 && half.height >= 44,
		`${half.width}×${half.height}`
	);
	// Only the rating's own buttons: the whisk chips on this form are pressed too.
	const state = () =>
		page.evaluate(() =>
			[...document.querySelectorAll('button[aria-pressed="true"][aria-label$=" of 5"]')]
				.map((b) => b.getAttribute('aria-label'))
				.join(',')
		);
	await page.mouse.click(half.x + half.width / 2, half.y + 3); // near the top of the hit box, off the dot
	check('a tap near a dot still rates', (await state()) === '3.5 of 5', await state());
	await page.getByRole('button', { name: '3.5 of 5', exact: true }).click();
	check('tapping the same rating clears it', (await state()) === '');
	const boxes = await page
		.locator('button[aria-pressed][aria-label$=" of 5"]')
		.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
	check(
		'rating hit boxes do not overlap',
		boxes.every((b, i) => i === 0 || b[0] >= boxes[i - 1][1] - 0.5),
		JSON.stringify(boxes.slice(0, 3))
	);

	// A held stepper runs. Before: one step per tap, twenty taps to koicha.
	const stepper = page.getByRole('button', { name: 'Increase powder' });
	await stepper.scrollIntoViewIfNeeded();
	const plus = await stepper.boundingBox();
	await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2);
	await page.mouse.down();
	await settle(1300);
	await page.mouse.up();
	const held = Number((await text()).match(/POWDER − ([\d.]+) g/)?.[1]);
	check('holding a stepper keeps stepping', held >= 2.8, `reached ${held}`);
	await page.getByRole('button', { name: 'Increase powder' }).click();
	const after = Number((await text()).match(/POWDER − ([\d.]+) g/)?.[1]);
	check(
		'and a tap after a hold is exactly one step',
		Math.abs(after - held - 0.1) < 0.001,
		`${held} → ${after}`
	);
});

// ── Backup ───────────────────────────────────────────────────────────────────
await journey('backup', async ({ page, go, settle, text, rows, addTin }) => {
	await go('/settings');
	// Before: "Saved · 6:08 PM" on arrival, before anything had been touched.
	check('settings does not claim to have saved on arrival', !/Saved ·/.test(await text()));
	await page.getByRole('radio', { name: 'Koicha' }).click();
	await settle(300);
	check('and does once something changes', /Saved ·/.test(await text()));
	await page.getByRole('radio', { name: 'Night' }).click();
	await settle(300);
	await addTin('Eiju', 'Marukyu Kōyamaen');
	await go('/sessions/new/personal');
	await page.getByRole('button', { name: 'Save session' }).click();
	await settle(700);
	await go('/settings');
	const [download] = await Promise.all([
		page.waitForEvent('download', { timeout: 8000 }),
		page.getByRole('button', { name: /download backup/i }).click()
	]);
	const file = await download.path();
	const backup = JSON.parse(await readFile(file, 'utf8'));
	check(
		'the backup holds the log',
		backup.tins?.length === 1 && backup.sessions?.length === 1 && backup.format >= 3
	);

	await page.evaluate(async () => {
		await new Promise((ok) => {
			const r = indexedDB.deleteDatabase('chawan');
			r.onsuccess = r.onerror = r.onblocked = () => ok();
		});
		localStorage.clear();
	});
	await go('/settings');
	await page.locator('input[type="file"]').setInputFiles(file);
	await settle(900);
	await page.locator('.confirm-sheet button', { hasText: /restore/i }).click();
	await settle(1200);
	check(
		'a wiped app restores its log',
		(await rows('tins')).length === 1 && (await rows('sessions')).length === 1
	);
	check(
		'and its settings',
		(await page.evaluate(() => document.documentElement.dataset.theme)) === 'night'
	);

	// A backup from a newer app. Before: it asked to confirm first, then refused.
	await page.locator('input[type="file"]').setInputFiles({
		name: 'newer.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify({ app: 'chawan', format: 99, tins: [], sessions: [] }))
	});
	await settle(700);
	check(
		'a backup from a newer app is refused at once',
		/newer version of Chawan/.test(await text()) &&
			(await page.locator('.confirm-sheet').count()) === 0
	);
	await page.locator('input[type="file"]').setInputFiles({
		name: 'junk.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{"not":')
	});
	await settle(700);
	check('a file that is not a backup says so', /Could not read the file/.test(await text()));
});

// ── Dead ends ────────────────────────────────────────────────────────────────
await journey('dead ends', async ({ page, go, text }) => {
	for (const [r, says] of [
		['/sessions/nope', /Session not found/],
		['/sessions/nope/edit', /Session not found/],
		['/tins/nope', /Tin not found/],
		['/tins/nope/edit', /Tin not found/],
		['/catalog/ip-kanro', /Not found/], // a product removed from the catalog
		['/nowhere', /wandered off/]
	]) {
		await go(r);
		check(`${r} says what is wrong`, says.test(await text()), (await text()).slice(0, 80));
		check(`${r} offers a way out`, (await page.locator('main a[href]').count()) > 0);
	}
});

await browser.close();
server.close();

const line = '-'.repeat(52);
console.log(`\nJourneys — ${passed.length} passed, ${failures.length} failed\n${line}`);
for (const p of passed) console.log(`  ✓ ${p}`);
if (failures.length) {
	console.log('');
	for (const f of failures) console.log(`  ✗ ${f}`);
	console.log(`\n${line}\nFAILED`);
	process.exit(1);
}
console.log(`${line}\nOK`);
