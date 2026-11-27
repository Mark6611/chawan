import { describe, expect, it } from 'vitest';
import { MATCHA_CATALOG, CATALOG_BY_ID, getCatalogEntry } from './matcha-catalog';
import { BRANDS } from './brands';
import { hasTaste } from './types';

describe('MATCHA_CATALOG data integrity', () => {
	it('has at least the v1 seed count (20 entries)', () => {
		expect(MATCHA_CATALOG.length).toBeGreaterThanOrEqual(20);
	});

	it('every id is unique', () => {
		const ids = MATCHA_CATALOG.map((e) => e.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('every brand id resolves in BRANDS', () => {
		for (const e of MATCHA_CATALOG) {
			expect(BRANDS[e.brand], `brand "${e.brand}" referenced by ${e.id}`).toBeTruthy();
		}
	});

	it('every taste profile is within ±1 on both axes', () => {
		for (const e of MATCHA_CATALOG.filter(hasTaste)) {
			expect(e.taste.x, `${e.id}.taste.x`).toBeGreaterThanOrEqual(-1);
			expect(e.taste.x, `${e.id}.taste.x`).toBeLessThanOrEqual(1);
			expect(e.taste.y, `${e.id}.taste.y`).toBeGreaterThanOrEqual(-1);
			expect(e.taste.y, `${e.id}.taste.y`).toBeLessThanOrEqual(1);
		}
	});

	it("the ten matcha on Marukyu's published chart all have taste coords", () => {
		// Marukyu publishes a chart; a charted mk-* entry without taste is a typo.
		// 極長安 is sold in the same line but is not on the chart.
		const offChart = new Set(['mk-kiwami-choan']);
		const marukyuMissing = MATCHA_CATALOG.filter(
			(e) => e.brand === 'marukyu' && !offChart.has(e.id) && !hasTaste(e)
		);
		expect(marukyuMissing, 'mk-* without taste coords').toEqual([]);
		expect(MATCHA_CATALOG.filter((e) => e.brand === 'marukyu' && hasTaste(e))).toHaveLength(10);
	});

	it('every product can be found on a label: it has kanji, and no two of a maker share it', () => {
		// The label scan matches on these. A product without kanji is invisible to
		// it; two of one maker with the same kanji could never be told apart.
		for (const e of MATCHA_CATALOG) expect(e.kanji, `${e.id} has no kanji`).toBeTruthy();
		const seen = new Set<string>();
		for (const e of MATCHA_CATALOG) {
			const key = `${e.brand}:${e.kanji}`;
			expect(seen.has(key), `${key} appears twice`).toBe(false);
			seen.add(key);
		}
	});

	it('holds the names the makers themselves print (checked 2026-11-27)', () => {
		// Each of these was wrong, or missing, before that date.
		expect(getCatalogEntry('mk-choan')?.kanji).toBe('長安');
		expect(getCatalogEntry('ip-sayaka')?.kanji).toBe('明昔');
		for (const gone of ['ip-kanro', 'ip-kaboku', 'ip-kanon', 'kb-aoi', 'kb-tachibanasaki']) {
			expect(getCatalogEntry(gone), `${gone} is not a matcha these makers sell`).toBeUndefined();
		}
	});

	it('id convention matches brand prefix', () => {
		const prefixForBrand: Record<string, string> = {
			marukyu: 'mk-',
			ippodo: 'ip-',
			kanbayashi: 'kb-'
		};
		for (const e of MATCHA_CATALOG) {
			const prefix = prefixForBrand[e.brand];
			expect(e.id.startsWith(prefix), `${e.id} should start with "${prefix}"`).toBe(true);
		}
	});

	it('CATALOG_BY_ID covers every entry', () => {
		for (const e of MATCHA_CATALOG) {
			expect(CATALOG_BY_ID[e.id]).toBe(e);
		}
	});

	it('getCatalogEntry returns the entry for a known id', () => {
		expect(getCatalogEntry('mk-eiju')?.name).toBe('Eiju');
	});

	it('getCatalogEntry returns undefined for an unknown id', () => {
		expect(getCatalogEntry('mk-doesntexist')).toBeUndefined();
	});
});
