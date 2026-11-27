// The matcha catalog — read-only reference library, ships in the JS bundle.
//
// v1 seed: 20 entries across three brands.
//   - Marukyu Kōyamaen: full 10 from their published flavor chart
//     (Aoarashi → Tenju on the diagonal sharp+refreshing → mild+full-body)
//   - Ippodo: 6 main products. They don't publish a taste chart — all
//     surface in the NotPlottedRail below the chart.
//   - Kanbayashi Shunsho: 4 products with inferred taste coords (best
//     human-judgement; refine when better source data lands).
//
// Adding an entry: pick a stable id (`<brand-prefix>-<kebab-name>`), set
// brand to a registered BrandId, fill grade + region + usucha/koicha
// suitability. Everything else is optional. taste is omitted when the
// maker doesn't publish a profile.
//
// Taste notes (`tasteNotes`) are short flavor descriptors curated as
// best-effort from each brand's public materials + the position on
// Marukyu's chart. Refine these in PRs when you've tasted a product
// and disagree with the published vocabulary.
//
// Note: Marukyu and Kanbayashi BOTH have a product called "Chigi no
// Shiro" — distinguish by brand-prefix in the id (mk-chigi-no-shiro vs
// kb-chigi-no-shiro). Different blends, same romaji name.

import type { CatalogEntry } from './types';

export const MATCHA_CATALOG: readonly CatalogEntry[] = [
	// ─── Marukyu Kōyamaen ──────────────────────────────────────
	{
		id: 'mk-aoarashi',
		brand: 'marukyu',
		name: 'Aoarashi',
		kanji: '青嵐',
		grade: 'culinary',
		region: 'uji',
		taste: { x: -0.85, y: -0.7 },
		usuchaSuitable: true,
		koichaSuitable: false,
		tasteNotes: ['bright', 'grassy', 'sharp'],
		description:
			"The sharpest, most refreshing end of Marukyu Kōyamaen's lineup. An everyday matcha for cooking, lattes, and casual usucha."
	},
	{
		id: 'mk-isuzu',
		brand: 'marukyu',
		name: 'Isuzu',
		kanji: '五十鈴',
		grade: 'culinary',
		region: 'uji',
		taste: { x: -0.6, y: -0.45 },
		usuchaSuitable: true,
		koichaSuitable: false,
		tasteNotes: ['brisk', 'vegetal', 'light umami']
	},
	{
		id: 'mk-chigi-no-shiro',
		brand: 'marukyu',
		name: 'Chigi no Shiro',
		kanji: '千木の白',
		grade: 'premium',
		region: 'uji',
		taste: { x: -0.4, y: -0.2 },
		usuchaSuitable: true,
		koichaSuitable: false,
		tasteNotes: ['delicate', 'vegetal', 'smooth']
	},
	{
		id: 'mk-yugen',
		brand: 'marukyu',
		name: 'Yugen',
		kanji: '又玄',
		grade: 'premium',
		region: 'uji',
		taste: { x: -0.15, y: 0.05 },
		usuchaSuitable: true,
		koichaSuitable: false,
		tasteNotes: ['mellow', 'umami', 'balanced']
	},
	{
		id: 'mk-wako',
		brand: 'marukyu',
		name: 'Wako',
		kanji: '和光',
		grade: 'ceremonial',
		region: 'uji',
		taste: { x: 0, y: 0 },
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['balanced', 'mellow', 'gentle umami'],
		description:
			"The center of Marukyu Kōyamaen's flavor chart — a balanced ceremonial usucha that sits at the origin of sharp / mild and refreshing / full-body."
	},
	{
		id: 'mk-kinrin',
		brand: 'marukyu',
		name: 'Kinrin',
		kanji: '金輪',
		grade: 'ceremonial',
		region: 'uji',
		taste: { x: 0.25, y: 0.25 },
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['smooth', 'rich umami', 'sweet finish']
	},
	{
		id: 'mk-unkaku',
		brand: 'marukyu',
		name: 'Unkaku',
		kanji: '雲鶴',
		grade: 'ceremonial',
		region: 'uji',
		taste: { x: 0.4, y: 0.4 },
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['creamy', 'deep umami', 'lingering sweetness']
	},
	{
		id: 'mk-eiju',
		brand: 'marukyu',
		name: 'Eiju',
		kanji: '永寿',
		grade: 'ceremonial',
		region: 'uji',
		taste: { x: 0.55, y: 0.55 },
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['mellow', 'umami', 'natural sweetness'],
		description:
			"One of Marukyu Kōyamaen's widely-loved ceremonial matchas — full-bodied, mellow, with a quiet natural sweetness."
	},
	{
		id: 'mk-choan',
		brand: 'marukyu',
		name: 'Choan',
		// 長安, read ちょうあん on the maker's page and written so on the tin. This
		// said 長寿 until 2026-11-27 — a real tin would never have matched it.
		kanji: '長安',
		grade: 'ceremonial',
		region: 'uji',
		taste: { x: 0.7, y: 0.65 },
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['rich', 'deep umami', 'creamy']
	},
	{
		// Sold beside Choan in the same line (20g and 40g tins). Not on the maker's
		// published chart, so it carries no taste position. It is here because its
		// name CONTAINS Choan's: without an entry of its own, a scan of this tin
		// would be recorded as plain Choan.
		id: 'mk-kiwami-choan',
		brand: 'marukyu',
		name: 'Kiwami Choan',
		kanji: '極長安',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: true
	},
	{
		id: 'mk-tenju',
		brand: 'marukyu',
		name: 'Tenju',
		kanji: '天授',
		grade: 'ceremonial',
		region: 'uji',
		taste: { x: 0.85, y: 0.7 },
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['deep umami', 'creamy', 'koicha-prized'],
		description:
			"The top-right corner of Marukyu's chart. Mild, deeply full-bodied, prized for koicha."
	},

	// ─── Ippodo ───────────────────────────────────────────────
	// No published taste chart, so every entry surfaces in the NotPlottedRail.
	//
	// Names, kanji and readings checked against Ippodo's own three shops
	// (ippodo-tea.co.jp, the global shop and ippodotea.com) on 2026-11-27, highest
	// grade first. Three entries that stood here before were not matcha at all —
	// Kanro is a gyokuro, Kaboku (嘉木) a sencha, and no "Kanon" exists — and were
	// removed. A tin linked to one of those ids simply has no catalog entry now;
	// nothing reads it but the "tried" marker. Grade, and usucha / koicha for the
	// entries added on that date, are this app's reading of the maker's ranking.
	// `labelNames` holds the short form Ippodo prints on export boxes ("KAN Matcha").
	{
		id: 'ip-kanza',
		brand: 'ippodo',
		name: 'Kanza',
		kanji: '閑坐',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: true
	},
	{
		id: 'ip-kuon',
		brand: 'ippodo',
		name: 'Kuon',
		kanji: '久遠',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: true
	},
	{
		id: 'ip-ummon-no-mukashi',
		brand: 'ippodo',
		name: 'Ummon no Mukashi',
		kanji: '雲門の昔',
		labelNames: ['Ummon'],
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['rich', 'thick', 'deep umami']
	},
	{
		id: 'ip-shoin-no-mukashi',
		brand: 'ippodo',
		name: 'Shoin no Mukashi',
		kanji: '松韻の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: true
	},
	{
		// Sold by Ippodo's US shop only (40g can); its FAQ says it is the same powder
		// as Shoin no Mukashi in a different size.
		id: 'ip-seiun',
		brand: 'ippodo',
		name: 'Seiun',
		kanji: '青雲',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: true
	},
	{
		// The label prints the two kanji 明昔, with さやかの as small furigana beside
		// 明 — never さやか on its own, which is what this entry said until 2026-11-27.
		// Boxes for export read "SAYAKA Matcha".
		id: 'ip-sayaka',
		brand: 'ippodo',
		name: 'Sayaka',
		kanji: '明昔',
		labelNames: ['さやかの昔', 'さやか', 'Sayaka no Mukashi'],
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false,
		tasteNotes: ['bright', 'fresh', 'everyday usucha']
	},
	{
		id: 'ip-kan-no-shiro',
		brand: 'ippodo',
		name: 'Kan no Shiro',
		kanji: '関の白',
		labelNames: ['Kan'],
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'ip-ikuyo-no-mukashi',
		brand: 'ippodo',
		name: 'Ikuyo no Mukashi',
		kanji: '幾世の昔',
		labelNames: ['Ikuyo'],
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: true,
		tasteNotes: ['full-bodied', 'rich umami', 'versatile']
	},
	{
		id: 'ip-wakaki-shiro',
		brand: 'ippodo',
		name: 'Wakaki Shiro',
		kanji: '若き白',
		labelNames: ['Wakaki'],
		grade: 'premium',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'ip-hatsu-mukashi',
		brand: 'ippodo',
		name: 'Hatsu Mukashi',
		kanji: '初昔',
		labelNames: ['Hatsu'],
		grade: 'premium',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},

	// ─── Kanbayashi Shunsho (上林春松本店) ───────────────────────
	// The maker's whole regular matcha list, as its online shop gave it on
	// 2026-11-27: exact characters, readings from its own furigana, and its own
	// split into 御濃茶 (koicha) and 御薄茶 (usucha) — which is all the two
	// "suitable" flags mean here. No taste positions: the maker publishes none.
	// Every tin is sold as 20g and 40g.
	//
	// The four entries that stood here before (Tenju no Mukashi, Chigi no Shiro,
	// Aoi, Tachibanasaki) are not Kanbayashi products and were removed.
	{
		id: 'kb-hatsu-mukashi',
		brand: 'kanbayashi',
		name: 'Hatsu Mukashi',
		kanji: '初昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-ato-mukashi',
		brand: 'kanbayashi',
		name: 'Ato Mukashi',
		kanji: '後昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-baba-mukashi',
		brand: 'kanbayashi',
		name: 'Baba Mukashi',
		kanji: '祖母昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-hijiri-mukashi',
		brand: 'kanbayashi',
		name: 'Hijiri Mukashi',
		kanji: '聖り昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-sazumi-mukashi',
		brand: 'kanbayashi',
		name: 'Sazumi Mukashi',
		kanji: '早摘昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-zuiho',
		brand: 'kanbayashi',
		name: 'Zuiho',
		kanji: '瑞鳳',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-matsukaze-mukashi',
		brand: 'kanbayashi',
		name: 'Matsukaze Mukashi',
		kanji: '松風昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-goku-mukashi',
		brand: 'kanbayashi',
		name: 'Goku Mukashi',
		kanji: '極昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'kb-konomi-no-shiro',
		brand: 'kanbayashi',
		name: 'Konomi no Shiro',
		kanji: '好の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'kb-yuzuriha-mukashi',
		brand: 'kanbayashi',
		name: 'Yuzuriha Mukashi',
		kanji: 'ゆずり葉昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'kb-biwa-no-shiro',
		brand: 'kanbayashi',
		name: 'Biwa no Shiro',
		kanji: '琵琶の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'kb-mozu-mukashi',
		brand: 'kanbayashi',
		name: 'Mozu Mukashi',
		kanji: '万代昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'kb-aya-no-mori',
		brand: 'kanbayashi',
		name: 'Aya no Mori',
		kanji: '綾の森',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'kb-ryo-no-kage',
		brand: 'kanbayashi',
		name: 'Ryo no Kage',
		kanji: '龍の影',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// Omotesenke — 猶有斎宗匠御好
		id: 'kb-hashitate-no-mukashi',
		brand: 'kanbayashi',
		name: 'Hashitate no Mukashi',
		kanji: '橋立の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-mikazuki-no-shiro',
		brand: 'kanbayashi',
		name: 'Mikazuki no Shiro',
		kanji: '三日月の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// Omotesenke — 而妙斎宗匠御好
		id: 'kb-yoshi-no-mori',
		brand: 'kanbayashi',
		name: 'Yoshi no Mori',
		kanji: '吉の森',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-tonouchi-mukashi',
		brand: 'kanbayashi',
		name: 'Tonouchi Mukashi',
		kanji: '戸の内昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-komatsu-no-shiro',
		brand: 'kanbayashi',
		name: 'Komatsu no Shiro',
		kanji: '小松の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// Urasenke — 坐忘斎宗匠御好
		id: 'kb-kashin-no-mukashi',
		brand: 'kanbayashi',
		name: 'Kashin no Mukashi',
		kanji: '嘉辰の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-ryokumo-no-mukashi',
		brand: 'kanbayashi',
		name: 'Ryokumo no Mukashi',
		kanji: '緑毛の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-goun-no-shiro',
		brand: 'kanbayashi',
		name: 'Goun no Shiro',
		kanji: '五雲の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		id: 'kb-sokaku-no-shiro',
		brand: 'kanbayashi',
		name: 'Sokaku no Shiro',
		kanji: '双鶴の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// Urasenke — 鵬雲斎宗匠御好
		id: 'kb-shoun',
		brand: 'kanbayashi',
		name: 'Shoun',
		kanji: '翔雲',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-shoho',
		brand: 'kanbayashi',
		name: 'Shoho',
		kanji: '祥宝',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-hana-no-shiro',
		brand: 'kanbayashi',
		name: 'Hana no Shiro',
		kanji: '華の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// 利休居士四百年忌記念
		id: 'kb-somei-no-mukashi',
		brand: 'kanbayashi',
		name: 'Somei no Mukashi',
		kanji: '爽明の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-koko-no-shiro',
		brand: 'kanbayashi',
		name: 'Koko no Shiro',
		kanji: '好古の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// Enshu-ryu — 宗実家元御好 (a koicha named 白, an usucha named 昔)
		id: 'kb-seitan-no-shiro',
		brand: 'kanbayashi',
		name: 'Seitan no Shiro',
		kanji: '清湍乃白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-momoyo-no-mukashi',
		brand: 'kanbayashi',
		name: 'Momoyo no Mukashi',
		kanji: '百夜の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// Enshu-ryu — 紅心宗慶宗匠御好 (the same reversal)
		id: 'kb-kirihara-no-shiro',
		brand: 'kanbayashi',
		name: 'Kirihara no Shiro',
		kanji: '桐原乃白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-izumi-no-mukashi',
		brand: 'kanbayashi',
		name: 'Izumi no Mukashi',
		kanji: '泉の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	},
	{
		// Sohen-ryu — 幽々斎宗匠御好
		id: 'kb-hatsune-no-mukashi',
		brand: 'kanbayashi',
		name: 'Hatsune no Mukashi',
		kanji: '初音の昔',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: false,
		koichaSuitable: true
	},
	{
		id: 'kb-sachi-no-shiro',
		brand: 'kanbayashi',
		name: 'Sachi no Shiro',
		kanji: '幸の白',
		grade: 'ceremonial',
		region: 'uji',
		usuchaSuitable: true,
		koichaSuitable: false
	}
];

/** Map id → entry for O(1) detail / picker lookup. */
export const CATALOG_BY_ID: Record<string, CatalogEntry> = Object.fromEntries(
	MATCHA_CATALOG.map((e) => [e.id, e])
);

export function getCatalogEntry(id: string): CatalogEntry | undefined {
	return CATALOG_BY_ID[id];
}
