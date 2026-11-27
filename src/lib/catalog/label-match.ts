// What a photographed tin says, worked out from the text the phone read off it.
//
// The native side (ios/App/App/LabelScanPlugin.swift) only turns pixels into
// lines of text. Everything that needs judgement lives here, where it can be
// tested without a phone: which maker, which catalog product, how many grams.
//
// This is recognition, not translation. A matcha name is a proper noun — 永寿 is
// "Eiju", and a translator would offer "eternal longevity". The catalog already
// holds each product's kanji beside its romaji name, maker, grade and region, so
// finding the kanji on the label answers every field of the form at once.

import { MATCHA_CATALOG } from './matcha-catalog';
import type { BrandId, CatalogEntry } from './types';
import type { Region } from '../db/types';

export interface LabelRead {
	/** The one product the label names. Absent when nothing matched, or when more
	 *  than one did and the label does not settle it. */
	entry?: CatalogEntry;
	/** `entry` was reached with one character misread, not read outright. Worth
	 *  offering; not worth filling a form with unasked. */
	approximate?: boolean;
	/** Products to choose between when `entry` is absent: the tied matches, or —
	 *  when only the maker was read — everything that maker has in the catalog. */
	candidates: CatalogEntry[];
	/** The maker whose mark is on the label. */
	brand?: BrandId;
	/** Net weight printed on the label, in grams. */
	weightGrams?: number;
	/** Growing region named on the label. Only of use when no product matched —
	 *  a catalog product brings its own. */
	region?: Region;
	/** Printed lines that could be the name, for a tin the catalog does not know:
	 *  short Japanese text that is not the maker, a weight or label boilerplate.
	 *  Most people cannot type 雲鶴; they can tap it. */
	nameCandidates: string[];
}

/** How each maker signs a tin, and which other companies' names contain the
 *  same characters. A Record over BrandId, so adding a brand to the catalog
 *  without saying how to recognise it is a type error, not a silent miss. The
 *  longest mark found decides between two makers.
 *
 *  Marukyu Kōyamaen's tin does not spell 丸久 out: the side strip reads 宇治, a
 *  circled 久 (a logo, not text), then 小山園. So 小山園 alone has to count — and
 *  山政小山園 (Yamamasa Koyamaen), a different company, has to be ruled out by
 *  name. Likewise 上林 is shared by 上林三入 and others, so only 上林春松 counts. */
const BRAND_MARKS: Record<BrandId, { ja: string[]; latin: string[]; not?: string[] }> = {
	marukyu: {
		ja: ['丸久小山園', '小山園'],
		latin: ['marukyu koyamaen', 'marukyu', 'koyamaen'],
		not: ['山政', 'yamamasa']
	},
	ippodo: { ja: ['一保堂'], latin: ['ippodo'] },
	// The tin itself carries かんばやしの御抹茶 in gold, and the house name in a seal.
	kanbayashi: { ja: ['上林春松', 'かんばやし'], latin: ['kanbayashi shunsho', 'shunsho'] }
};

// Tins are often set in older character forms than the catalog uses, and text
// recognition reads what is printed: Ippodo's own mark came back as 一保堂茶舖,
// with the old 舖. Fold each onto the form the catalog spells.
const VARIANTS: Record<string, string> = {
	壽: '寿',
	舖: '舗',
	圓: '園',
	// The particle "no" is printed three ways in product names.
	乃: 'の',
	之: 'の',
	ノ: 'の'
};

/** Japanese text as one unbroken run: no spaces, no punctuation, no line breaks.
 *  A vertical name can come back one character per line, so the lines are joined
 *  before anything is searched for. */
function japaneseRun(text: string): string {
	return [...text.normalize('NFKC')]
		.map((ch) => VARIANTS[ch] ?? ch)
		.join('')
		.replace(/[^\p{L}\p{N}]/gu, '');
}

/** Latin text as lowercase words padded with spaces, so " eiju " matches a word
 *  and never the inside of one. Macrons go: "Kōyamaen" and "Koyamaen" are equal. */
function latinWords(text: string): string {
	const words = text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
	return ` ${words} `;
}

// A name this short turns up by accident — 葵 is one character, "Aoi" three
// letters — so it only counts on a tin already known to be that maker's.
const MIN_KANJI_ALONE = 2;
const MIN_LATIN_ALONE = 4;

function findBrand(ja: string, latin: string): BrandId | undefined {
	let best: { id: BrandId; length: number } | undefined;
	let tied = false;
	for (const id of Object.keys(BRAND_MARKS) as BrandId[]) {
		const marks = BRAND_MARKS[id];
		if (marks.not?.some((m) => ja.includes(m) || latin.includes(` ${m} `))) continue;
		const found = [
			...marks.ja.filter((m) => ja.includes(m)),
			...marks.latin.filter((m) => latin.includes(` ${m} `))
		];
		if (!found.length) continue;
		const length = Math.max(...found.map((m) => m.length));
		if (!best || length > best.length) {
			best = { id, length };
			tied = false;
		} else if (length === best.length) {
			tied = true;
		}
	}
	// Two makers' marks of the same weight on one label: say nothing rather than guess.
	return best && !tied ? best.id : undefined;
}

// "30g", "40 g", "20ｇ入", "100グラム" — after NFKC the full-width forms are plain.
// Not a digit or a point before it, so "0.5g" is not read as five grams.
const WEIGHT = /(?<![\d.])(\d{1,3})\s*(?:g|グラム)(?![a-z])/gi;
// Nutrition panels quote everything per 100 g. That is not the size of the tin.
const PER_AMOUNT = /^\s*(?:当|あたり|中|につき)/;
const NET_HINT = /内容量|正味|net|入/i;

function findWeight(lines: readonly string[]): number | undefined {
	let fallback: number | undefined;
	for (const raw of lines) {
		const line = raw.normalize('NFKC');
		for (const m of line.matchAll(WEIGHT)) {
			const grams = Number(m[1]);
			if (grams < 5 || grams > 500) continue;
			if (PER_AMOUNT.test(line.slice(m.index + m[0].length))) continue;
			// A line that says it is the net weight wins outright.
			if (NET_HINT.test(line)) return grams;
			fallback ??= grams;
		}
	}
	return fallback;
}

// Where the leaf was grown, when the label says. A maker's ADDRESS is not that:
// "京都府宇治市" on the back of a tin is where the company sits.
const REGION_MARKS: Record<Exclude<Region, 'other'>, { ja: string[]; latin: string[] }> = {
	uji: { ja: ['宇治抹茶', '宇治茶', '宇治産'], latin: ['uji'] },
	nishio: { ja: ['西尾'], latin: ['nishio'] },
	yame: { ja: ['八女'], latin: ['yame'] },
	kagoshima: { ja: ['鹿児島', '知覧', '霧島'], latin: ['kagoshima'] },
	shizuoka: { ja: ['静岡'], latin: ['shizuoka'] }
};

function findRegion(ja: string, latin: string): Region | undefined {
	const found = (Object.keys(REGION_MARKS) as (keyof typeof REGION_MARKS)[]).filter((id) => {
		const marks = REGION_MARKS[id];
		return (
			marks.ja.some((m) => ja.includes(m)) || marks.latin.some((m) => latin.includes(` ${m} `))
		);
	});
	// A blend's label can name two; that is not one region.
	return found.length === 1 ? found[0] : undefined;
}

// What a tin says about itself that is never its name.
const NOT_A_NAME =
	/内容量|正味|賞味|消費|期限|保存|原材料|名称|製造|販売|加工|株式会社|有限会社|本店|茶舗|茶舖|京都|宇治|西尾|八女|鹿児島|知覧|霧島|静岡|日本|開封|お早め|直射|高温|多湿|冷暗所|冷蔵|電話|〒|グラム|缶|詰|栄養|成分|エネルギー|たんぱく|脂質|炭水化物|食塩/;
// Said before or after the name on the same line: "抹茶 雲鶴", "御濃茶 祥雲の昔".
const TEA_WORDS = /御?(?:抹茶|濃茶|薄茶|茶)|有機|オーガニック/g;
const HAS_JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const MAX_NAME_CANDIDATES = 4;

function findNameCandidates(lines: readonly string[]): string[] {
	const marks = Object.values(BRAND_MARKS).flatMap((m) => m.ja);
	const out: string[] = [];
	for (const raw of lines) {
		let text = raw.normalize('NFKC').replace(/\s+/g, '');
		if (/\d/.test(text) || NOT_A_NAME.test(text)) continue;
		if (marks.some((m) => japaneseRun(text).includes(m))) continue;
		text = text.replace(TEA_WORDS, '').replace(/[^\p{L}]/gu, '');
		if (text.length < 2 || text.length > 8 || !HAS_JAPANESE.test(text)) continue;
		if (!out.includes(text)) out.push(text);
		if (out.length === MAX_NAME_CANDIDATES) break;
	}
	return out;
}

/** Read a label. `lines` is the recognised text, one printed line per item, in
 *  any order. Pure — the same lines always give the same answer. */
export function readLabel(
	lines: readonly string[],
	catalog: readonly CatalogEntry[] = MATCHA_CATALOG
): LabelRead {
	const ja = japaneseRun(lines.join(''));
	const latin = latinWords(lines.join(' '));
	const brand = findBrand(ja, latin);
	const weightGrams = findWeight(lines);
	const region = findRegion(ja, latin);

	// Every way each product's name is printed, in the script it is printed in.
	const hits: { entry: CatalogEntry; ja?: string; latin?: string }[] = [];
	for (const entry of catalog) {
		const sameMaker = brand === entry.brand;
		const printed = [entry.kanji, ...(entry.labelNames ?? [])].filter((n): n is string => !!n);
		const longestFound = (names: string[], text: string, alone: (n: string) => boolean) =>
			names
				.filter((n) => text.includes(n) && (alone(n) || sameMaker))
				.sort((a, b) => b.length - a.length)[0];
		const foundJa = longestFound(
			printed.filter((n) => HAS_JAPANESE.test(n)).map(japaneseRun),
			ja,
			(n) => n.length >= MIN_KANJI_ALONE
		);
		const foundLatin = longestFound(
			[entry.name, ...printed.filter((n) => !HAS_JAPANESE.test(n))].map(latinWords),
			latin,
			(n) => n.trim().length >= MIN_LATIN_ALONE
		);
		if (foundJa || foundLatin) hits.push({ entry, ja: foundJa, latin: foundLatin });
	}

	// 長安 is all of one product's name and the end of another's (極長安), and
	// "Choan" sits inside "Kiwami Choan" the same way. When the longer name is on
	// the label, the shorter one is not a second product.
	const inside = (key: 'ja' | 'latin', name: string | undefined) =>
		name !== undefined &&
		hits.some((o) => {
			const other = o[key];
			return other !== undefined && other.length > name.length && other.includes(name);
		});
	let matches = hits
		.filter((h) => !inside('ja', h.ja) && !inside('latin', h.latin))
		.map((h) => h.entry);

	// Two makers sell a 初昔. The maker's mark decides — and a product from a maker
	// other than the one on the tin is a coincidence, not a match.
	if (brand) matches = matches.filter((e) => e.brand === brand);

	// A product settles everything; without one, pass on what else was printed.
	if (matches.length === 1) {
		return { entry: matches[0], candidates: [], brand, weightGrams, nameCandidates: [] };
	}
	// Nothing read outright, on a tin whose maker is known: was it one character
	// off? If exactly one of that maker's products is, offer it.
	if (matches.length === 0 && brand) {
		const near = nearMatches(catalog, brand, ja, latin);
		if (near.length === 1) {
			return {
				entry: near[0],
				approximate: true,
				candidates: ofMaker(catalog, brand, ja),
				brand,
				weightGrams,
				nameCandidates: []
			};
		}
	}
	return {
		candidates: matches.length > 1 ? matches : brand ? ofMaker(catalog, brand, ja) : [],
		brand,
		weightGrams,
		region,
		nameCandidates: findNameCandidates(lines)
	};
}

// One misread character is the usual miss on a real tin. Ippodo's own product
// photo of 雲門の昔 came back from Live Text as 雲限の昔, beside "MMON" for UMMON.
// So: a name of four characters or more with exactly one character wrong, or a
// one-word Latin name of five letters or more one edit away. Only for a maker
// already identified, and only if a single product fits — two-character names
// are left out altogether (明昔 and 初昔 are one character apart).
const NEAR_MIN_KANJI = 4;
const NEAR_MIN_LATIN = 5;

function oneCharOff(text: string, name: string): boolean {
	for (let at = 0; at + name.length <= text.length; at++) {
		let wrong = 0;
		for (let i = 0; i < name.length && wrong < 2; i++) if (text[at + i] !== name[i]) wrong++;
		if (wrong === 1) return true;
	}
	return false;
}

/** True when `a` becomes `b` by one insertion, deletion or substitution. */
function oneEditApart(a: string, b: string): boolean {
	if (a === b || Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && i < b.length && a[i] === b[i]) i++;
	const rest = (x: string, from: number) => x.slice(from);
	if (a.length === b.length) return rest(a, i + 1) === rest(b, i + 1);
	return a.length > b.length ? rest(a, i + 1) === rest(b, i) : rest(a, i) === rest(b, i + 1);
}

function nearMatches(
	catalog: readonly CatalogEntry[],
	brand: BrandId,
	ja: string,
	latin: string
): CatalogEntry[] {
	const words = latin.trim().split(' ').filter(Boolean);
	return catalog.filter((entry) => {
		if (entry.brand !== brand) return false;
		const printed = [entry.kanji, entry.name, ...(entry.labelNames ?? [])].filter(
			(n): n is string => !!n
		);
		return printed.some((raw) => {
			if (HAS_JAPANESE.test(raw)) {
				const name = japaneseRun(raw);
				return name.length >= NEAR_MIN_KANJI && oneCharOff(ja, name);
			}
			const name = latinWords(raw).trim();
			if (name.includes(' ') || name.length < NEAR_MIN_LATIN) return false;
			return words.some((w) => oneEditApart(w, name));
		});
	});
}

/** A maker's products, for a tin whose maker was read and whose name was not —
 *  the usual miss, since names are brushed and marks are not. A label that says
 *  it is 御濃茶 or 御薄茶 halves the list (Kanbayashi's runs to 34). */
function ofMaker(catalog: readonly CatalogEntry[], brand: BrandId, ja: string): CatalogEntry[] {
	const all = catalog.filter((e) => e.brand === brand);
	const koicha = ja.includes('濃茶');
	const usucha = ja.includes('薄茶');
	if (koicha === usucha) return all;
	const some = all.filter((e) => (koicha ? e.koichaSuitable : e.usuchaSuitable));
	return some.length > 0 ? some : all;
}

/** True when the label gave nothing the form can use. */
export function isEmptyRead(read: LabelRead): boolean {
	return (
		!read.entry &&
		read.candidates.length === 0 &&
		!read.brand &&
		read.weightGrams === undefined &&
		!read.region &&
		read.nameCandidates.length === 0
	);
}
