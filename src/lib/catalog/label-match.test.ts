import { describe, expect, it } from 'vitest';
import { isEmptyRead, readLabel } from './label-match';
import { MATCHA_CATALOG } from './matcha-catalog';

const id = (lines: string[]) => readLabel(lines).entry?.id;

describe('readLabel — what the recogniser really returned', () => {
	// These three are the Live Text transcripts of the mock labels measured on
	// macOS 27.2 (vertical product name, vertical maker, one horizontal line).
	it('reads a Marukyu Kōyamaen tin', () => {
		const read = readLabel(['丸久小山園', '永寿', '抹茶 内容量 30g 賞味期限 2027.03.15']);
		expect(read.entry?.id).toBe('mk-eiju');
		expect(read.brand).toBe('marukyu');
		expect(read.weightGrams).toBe(30);
	});

	it('reads an Ippodo tin whose mark is set in the old 舖', () => {
		const read = readLabel(['一保堂茶舖', '雲門の昔', '抹茶 40g']);
		expect(read.entry?.id).toBe('ip-ummon-no-mukashi');
		expect(read.brand).toBe('ippodo');
		expect(read.weightGrams).toBe(40);
	});

	it('reads only what the fallback engine sees: the weight', () => {
		// VNRecognizeTextRequest returned nothing for the vertical name and maker.
		const read = readLabel(['抹茶 内容量 30g 賞味期限 2027.03.15']);
		expect(read.entry).toBeUndefined();
		expect(read.candidates).toEqual([]);
		expect(read.weightGrams).toBe(30);
		expect(isEmptyRead(read)).toBe(false);
	});
});

describe('readLabel — harder photos, as the recogniser returned them', () => {
	// Live Text transcripts of mock labels at the size the app stores a photo
	// (1280px JPEG): gold on dark green, tilted, small in the frame, sideways.
	it.each([
		['gold on green', ['丸久小山園', '永寿', '抹茶内容量 40g'], 'mk-eiju', 40],
		['tilted 8°', ['丸久小山園', '雲鶴', '抹茶 内容量 20g'], 'mk-unkaku', 20],
		['tilted 12°, old 舖', ['一保堂茶舖', '幾世の昔', '抹茶 40g入'], 'ip-ikuyo-no-mukashi', 40],
		// At 25° the maker's mark came back twice, once misread as 丸久小山関.
		['tilted 25°, small', ['丸久小山園', '丸久小山関', '金輪', '抹茶 内容量 40g'], 'mk-kinrin', 40],
		['sideways', ['丸久小山園', '天授', '抹茶 20g'], 'mk-tenju', 20]
	])('%s', (_name, lines, productId, grams) => {
		const read = readLabel(lines);
		expect(read.entry?.id).toBe(productId);
		expect(read.weightGrams).toBe(grams);
	});
});

describe('readLabel — the product', () => {
	it('finds every catalog product from its own kanji and maker mark', () => {
		const marks = { marukyu: '丸久小山園', ippodo: '一保堂茶舗', kanbayashi: '上林春松本店' };
		for (const entry of MATCHA_CATALOG) {
			if (!entry.kanji) continue;
			expect(id([marks[entry.brand], entry.kanji, '抹茶'])).toBe(entry.id);
		}
	});

	it('joins a vertical name that came back one character per line', () => {
		expect(id(['丸久小山園', '金', '輪', '40g'])).toBe('mk-kinrin');
	});

	it('ignores spaces and punctuation inside the name', () => {
		expect(id(['一保堂', '幾世 の 昔'])).toBe('ip-ikuyo-no-mukashi');
	});

	it('folds old character forms onto the catalog spelling', () => {
		expect(id(['丸久小山園', '永壽'])).toBe('mk-eiju');
		// The maker writes 清湍乃白; a label or a reading may give の.
		expect(id(['上林春松', '清湍乃白'])).toBe('kb-seitan-no-shiro');
		expect(id(['上林春松', '清湍の白'])).toBe('kb-seitan-no-shiro');
	});

	it('reads a romaji name on an export label', () => {
		expect(id(['MARUKYU KOYAMAEN', 'EIJU', 'Matcha 30g'])).toBe('mk-eiju');
		expect(id(['Ippodo Tea', 'Ummon-no-mukashi', 'NET WT. 40g (1.4oz)'])).toBe(
			'ip-ummon-no-mukashi'
		);
	});

	it('matches a romaji name as a word, never inside another word', () => {
		// "Wako" is a product; "Wakoucha" is black tea.
		expect(id(['wakoucha 50g'])).toBeUndefined();
	});

	it("finds Ippodo's Sayaka by what its label prints, 明昔", () => {
		// The catalog said さやか; the tin says 明昔 with さやかの as furigana.
		expect(id(['一保堂', '明昔', '抹茶'])).toBe('ip-sayaka');
		expect(id(['一保堂', 'さやかの', '明昔'])).toBe('ip-sayaka');
		expect(id(['IPPODO TEA', 'SAYAKA Matcha', '40g'])).toBe('ip-sayaka');
	});

	it('reads the short name Ippodo prints on export boxes', () => {
		expect(id(['IPPODO TEA', 'UMMON Matcha'])).toBe('ip-ummon-no-mukashi');
		expect(id(['IPPODO TEA', 'KAN Matcha'])).toBe('ip-kan-no-shiro');
		// "Kan" is three letters: without the maker it proves nothing.
		expect(id(['KAN Matcha'])).toBeUndefined();
	});

	it('knows a Kanbayashi tin by the かんばやしの御抹茶 it carries', () => {
		const read = readLabel(['かんばやしの', '御抹茶', '御濃茶 後昔', '40g']);
		expect(read.brand).toBe('kanbayashi');
		expect(read.entry?.id).toBe('kb-ato-mukashi');
	});
});

describe('readLabel — when the label does not settle it', () => {
	it('lets the maker decide between two products of the same name', () => {
		// Ippodo and Kanbayashi each sell a 初昔.
		expect(id(['一保堂', '初昔'])).toBe('ip-hatsu-mukashi');
		expect(id(['上林春松本店', '御濃茶 初昔'])).toBe('kb-hatsu-mukashi');
	});

	it('offers both when the maker was not read', () => {
		const read = readLabel(['初昔', '20g']);
		expect(read.entry).toBeUndefined();
		expect(read.candidates.map((e) => e.id).sort()).toEqual([
			'ip-hatsu-mukashi',
			'kb-hatsu-mukashi'
		]);
	});

	it('halves a long list when the label says koicha or usucha', () => {
		const all = readLabel(['上林春松本店']).candidates;
		const koicha = readLabel(['上林春松本店', '御濃茶']).candidates;
		const usucha = readLabel(['上林春松本店', '御薄茶']).candidates;
		expect(all.length).toBe(34);
		expect(koicha.length).toBeLessThan(all.length);
		expect(koicha.every((e) => e.koichaSuitable)).toBe(true);
		expect(usucha.every((e) => e.usuchaSuitable)).toBe(true);
		expect(koicha.length + usucha.length).toBe(all.length);
	});

	it("offers the maker's products when only the maker was read", () => {
		// The likely miss on a real tin: a brushed name the recogniser cannot read
		// beside a maker's mark in plain type that it can.
		const read = readLabel(['一保堂茶舗', '抹茶', '40g']);
		expect(read.entry).toBeUndefined();
		expect(read.brand).toBe('ippodo');
		expect(read.candidates.length).toBeGreaterThan(1);
		expect(read.candidates.every((e) => e.brand === 'ippodo')).toBe(true);
	});

	it('does not take a product from a maker other than the one on the tin', () => {
		const read = readLabel(['一保堂', '永寿']);
		expect(read.entry).toBeUndefined();
		expect(read.brand).toBe('ippodo');
	});

	it('names no maker when two marks of equal weight are on the label', () => {
		expect(readLabel(['Marukyu', 'Shunsho']).brand).toBeUndefined();
	});

	it('knows a Marukyu tin by 小山園 alone, as the tin prints it', () => {
		// The maker's own tin: 宇治, a circled-久 logo the recogniser may or may not
		// return, 小山園 — and the name in brush kanji with plain capitals beside it.
		const read = readLabel(['宇治', '小山園', '長安', 'CHOAN', '40g']);
		expect(read.brand).toBe('marukyu');
		expect(read.entry?.id).toBe('mk-choan');
		expect(read.weightGrams).toBe(40);
	});

	it('reads the plain capitals when the brushed kanji did not read', () => {
		expect(id(['宇治', '小山園', 'EIJU'])).toBe('mk-eiju');
		expect(id(['WAKO', '40g'])).toBe('mk-wako');
		expect(id(['AOARASHI'])).toBe('mk-aoarashi');
	});

	it('tells 極長安 from the 長安 its name contains', () => {
		expect(id(['小山園', '極長安'])).toBe('mk-kiwami-choan');
		expect(id(['小山園', '長安'])).toBe('mk-choan');
		expect(id(['小山園', '極上御濃茶 長安'])).toBe('mk-choan');
		expect(id(['Marukyu Koyamaen', 'KIWAMI CHOAN'])).toBe('mk-kiwami-choan');
	});

	it('does not mistake another company for one it shares a name with', () => {
		// 山政小山園 is not 丸久小山園, and 上林三入 is not 上林春松.
		expect(readLabel(['山政小山園', '抹茶 30g']).brand).toBeUndefined();
		expect(readLabel(['Yamamasa Koyamaen', 'Matcha']).brand).toBeUndefined();
		expect(readLabel(['上林三入', '抹茶']).brand).toBeUndefined();
	});

	it('returns an empty read for text that is not a tin', () => {
		const read = readLabel(['Hello', 'world']);
		expect(isEmptyRead(read)).toBe(true);
		expect(isEmptyRead(readLabel([]))).toBe(true);
	});
});

describe('readLabel — the weight', () => {
	const grams = (lines: string[]) => readLabel(lines).weightGrams;

	it('reads full-width digits and units', () => {
		expect(grams(['抹茶　２０ｇ入'])).toBe(20);
	});

	it('reads grams written out', () => {
		expect(grams(['内容量 100グラム'])).toBe(100);
	});

	it('skips the per-100 g line of a nutrition panel', () => {
		expect(grams(['栄養成分表示 100g当たり', '内容量 40g'])).toBe(40);
		expect(grams(['100gあたり エネルギー 324kcal'])).toBeUndefined();
	});

	it('prefers the line that says it is the net weight', () => {
		expect(grams(['2g per serving', 'NET WT. 30g'])).toBe(30);
	});

	it('does not read a decimal as its last digits', () => {
		expect(grams(['カフェイン 0.5g'])).toBeUndefined();
	});

	it('ignores a weight no tin has', () => {
		expect(grams(['2g'])).toBeUndefined();
		expect(grams(['900g'])).toBeUndefined();
	});
});

describe('readLabel — a tin the catalog does not know', () => {
	it('offers the printed name, not the maker, the weight or the boilerplate', () => {
		const read = readLabel([
			'山政小山園',
			'小倉山',
			'抹茶',
			'内容量 30g',
			'賞味期限 2027.03.15',
			'保存方法 高温多湿を避け冷暗所に保存',
			'京都府宇治市'
		]);
		expect(read.entry).toBeUndefined();
		// 山政小山園 is never taken for 丸久小山園, though it ends the same way.
		expect(read.brand).toBeUndefined();
		expect(read.nameCandidates).toEqual(['小倉山']);
		expect(read.weightGrams).toBe(30);
	});

	it('takes the name out from beside the word for the tea', () => {
		expect(readLabel(['御濃茶 祥雲の昔', '40g']).nameCandidates).toEqual(['祥雲の昔']);
		expect(readLabel(['抹茶　初昔']).nameCandidates).toEqual(['初昔']);
	});

	it('still offers the printed name when only the maker matched', () => {
		// A Marukyu tin that is not in the catalog: the maker's products are
		// offered, and so is what the label actually says.
		const read = readLabel(['丸久小山園', '松柏', '抹茶 20g']);
		expect(read.brand).toBe('marukyu');
		expect(read.candidates.length).toBeGreaterThan(1);
		expect(read.nameCandidates).toEqual(['松柏']);
	});

	it('does not offer the growing region as a name', () => {
		const read = readLabel(['小倉山', '八女抹茶', '静岡', '内容量 30g']);
		expect(read.nameCandidates).toEqual(['小倉山']);
	});

	it('offers no name once a product is matched', () => {
		expect(readLabel(['丸久小山園', '永寿', '抹茶']).nameCandidates).toEqual([]);
	});

	it('offers at most four, without repeats, and nothing in Latin letters', () => {
		const read = readLabel(['初昔', '初昔', '後昔', '松風', '好の白', '青松の白', 'MATCHA']);
		expect(read.nameCandidates).toEqual(['初昔', '後昔', '松風', '好の白']);
	});

	it('is not empty when a name is all it found', () => {
		expect(isEmptyRead(readLabel(['初昔']))).toBe(false);
	});
});

describe('readLabel — the region', () => {
	const region = (lines: string[]) => readLabel(lines).region;

	it('reads the region the label names', () => {
		expect(region(['八女抹茶', '30g'])).toBe('yame');
		expect(region(['西尾の抹茶'])).toBe('nishio');
		expect(region(['Organic Matcha', 'Kagoshima, Japan'])).toBe('kagoshima');
		expect(region(['宇治抹茶'])).toBe('uji');
	});

	it("does not take the maker's address for the region", () => {
		expect(region(['製造者 京都府宇治市宇治妙楽'])).toBeUndefined();
	});

	it('names none when the label names two', () => {
		expect(region(['八女', '静岡'])).toBeUndefined();
	});

	it('leaves the region to the catalog once a product is matched', () => {
		expect(readLabel(['丸久小山園', '永寿', '八女']).region).toBeUndefined();
	});
});

describe("readLabel — real tins (the makers' own product photos, read by Live Text)", () => {
	// Transcripts of the photographs on each maker's product page, 2026-11-27.
	// Small web images, brush calligraphy and all; nothing here is tidied up.
	it("reads Marukyu's brushed 長安 with its maker's strip unreadable", () => {
		const read = readLabel(['掠め', '長安', '極上震素', '長安', 'CHOAN', '宇张']);
		expect(read.entry?.id).toBe('mk-choan');
		expect(read.approximate).toBeUndefined();
	});

	it("reads Ippodo's 明昔 with both Latin words misread", () => {
		const read = readLabel([
			'PAYAKA',
			'Matcha',
			'鹂雲斎宗匠御好',
			'さやかの',
			'明昔',
			'Net Wt 20g 0.7oz.',
			'LPPODC',
			'It looks like from ou',
			'Please visit',
			'for international s'
		]);
		expect(read.entry?.id).toBe('ip-sayaka');
		expect(read.weightGrams).toBe(20);
	});

	it("reads Ippodo's 雲門の昔 from the photo that shows it whole", () => {
		const read = readLabel([
			'MON',
			'Matcha',
			'IPPODO TEA',
			'坐忘斎宗匠御好',
			'うん',
			'もん',
			'雲門の昔',
			'NetWt:20g 0.70z'
		]);
		expect(read.entry?.id).toBe('ip-ummon-no-mukashi');
		expect(read.approximate).toBeUndefined();
		expect(read.weightGrams).toBe(20);
	});

	it('offers 雲門の昔 as probable when one character was misread', () => {
		// 門 came back as 限, and UMMON as MMON.
		const read = readLabel([
			'MMON',
			'Matcha',
			'坐忘斎宗匠御好',
			'雲限の昔',
			'抹',
			'NetWt 20g 9.7oz',
			'IPPODO TEA'
		]);
		expect(read.entry?.id).toBe('ip-ummon-no-mukashi');
		expect(read.approximate).toBe(true);
		expect(read.brand).toBe('ippodo');
		expect(read.weightGrams).toBe(20);
		// The rest of the maker's list is still there if the guess is wrong.
		expect(read.candidates.length).toBeGreaterThan(1);
	});

	it("falls back to the maker's list when only the maker was legible", () => {
		const read = readLabel([
			'DA：',
			'Ma',
			'KA',
			'NetW+208-9',
			'抹',
			'IPPODO',
			'昔',
			'御：',
			'好',
			'It looks like from ou'
		]);
		expect(read.entry).toBeUndefined();
		expect(read.brand).toBe('ippodo');
		expect(read.candidates.length).toBeGreaterThan(1);
	});
});

describe('readLabel — one character off', () => {
	it('needs the maker: a near miss with no maker is not a match', () => {
		expect(readLabel(['雲限の昔']).entry).toBeUndefined();
	});

	it('leaves two- and three-character names alone', () => {
		// 明昔 and 初昔 are one character apart; so are 泉の昔 and half the list.
		expect(readLabel(['一保堂', '朋昔']).entry).toBeUndefined();
		expect(readLabel(['上林春松', '果の昔']).entry).toBeUndefined();
	});

	it('gives up when two products are each one character away', () => {
		const read = readLabel(['上林春松', '○○の昔']);
		expect(read.entry).toBeUndefined();
	});

	it('reads a Latin name one letter short or wrong, for a known maker', () => {
		expect(readLabel(['IPPODO TEA', 'SAYAK Matcha']).entry?.id).toBe('ip-sayaka');
		expect(readLabel(['IPPODO TEA', 'SAYAK Matcha']).approximate).toBe(true);
		expect(readLabel(['SAYAK Matcha']).entry).toBeUndefined();
	});

	it('never overrides a name that was read outright', () => {
		const read = readLabel(['一保堂', '幾世の昔', '雲限の昔']);
		expect(read.entry?.id).toBe('ip-ikuyo-no-mukashi');
		expect(read.approximate).toBeUndefined();
	});
});
