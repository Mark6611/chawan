<script lang="ts">
	// Shared form for new + edit tin. `tin` undefined = new; defined = edit.
	// Routes:
	//   /tins/new                — wraps with no tin
	//   /tins/[id]/edit          — wraps with the loaded tin
	// Saves through the repository, then navigates back to the list (new)
	// or the detail page (edit).

	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { repository } from '$lib/db/repository';
	import {
		GRADE_LABELS,
		REGION_LABELS,
		SUGGESTED_CULTIVARS,
		newId,
		nowIso,
		type Grade,
		type Region,
		type Tin
	} from '$lib/db/types';
	import { getCatalogEntry } from '$lib/catalog/matcha-catalog';
	import { snapshotForTin } from '$lib/catalog/snapshot';
	import { getBrand } from '$lib/catalog/brands';
	import { isEmptyRead, readLabel, type LabelRead } from '$lib/catalog/label-match';
	import type { CatalogEntry } from '$lib/catalog/types';
	import { isNative, recognizeLabel } from '$lib/native';
	import {
		CURRENCIES,
		formatPrice,
		getCurrency,
		parsePrice,
		readCurrency,
		writeCurrency
	} from '$lib/sessions/currency';
	import { downscalePhoto } from '$lib/tins/photo';

	import Eyebrow from './Eyebrow.svelte';
	import Display from './Display.svelte';
	import Mono from './Mono.svelte';
	import Hairline from './Hairline.svelte';
	import Field from './Field.svelte';
	import Segmented from './Segmented.svelte';
	import Stepper from './Stepper.svelte';
	import ChipGroup from './ChipGroup.svelte';
	import PrimaryButton from './PrimaryButton.svelte';
	import Button from './Button.svelte';

	let {
		tin
	}: {
		tin?: Tin;
	} = $props();

	// Snapshot the prop once so the form state initializers don't tie themselves
	// to the prop's reactive graph (we never reuse the same TinForm with a new
	// tin — the edit route only mounts us once the tin has loaded).
	const initial = untrack(() => tin);
	const isEdit = initial !== undefined;

	// URL params:
	//   ?name=...&returnTo=...   — from PersonalSessionForm's "Create new tin" flow
	//   ?catalogId=...           — from /catalog/[id]'s "Add to inventory" CTA
	// The catalog path prefills name/maker/grade/region/cultivar via
	// snapshotForTin and stamps the soft-link `catalogId` onto the new Tin.
	const urlName = untrack(() => page.url.searchParams.get('name') ?? '');
	const urlReturnTo = untrack(() => page.url.searchParams.get('returnTo'));
	const urlCatalogId = untrack(() => page.url.searchParams.get('catalogId') ?? undefined);
	const catalogSnapshot = untrack(() =>
		!initial && urlCatalogId
			? getCatalogEntry(urlCatalogId)
				? snapshotForTin(getCatalogEntry(urlCatalogId)!)
				: null
			: null
	);

	let name = $state(initial?.name ?? catalogSnapshot?.name ?? urlName);
	let maker = $state(initial?.maker ?? catalogSnapshot?.maker ?? '');
	let grade = $state<string>(initial?.grade ?? catalogSnapshot?.grade ?? 'ceremonial');
	let region = $state<string>(initial?.region ?? catalogSnapshot?.region ?? 'uji');
	let cultivar = $state(initial?.cultivar ?? catalogSnapshot?.cultivar ?? '');
	let weightGrams = $state(initial?.weightGrams ?? 30);
	let openedAt = $state(initial?.openedAt ?? '');
	let notes = $state(initial?.notes ?? '');
	// Soft link to the catalog. Carried through on edit, stamped when the tin
	// came from the catalog — and set by a label scan, which is the only way a
	// tin made by hand can gain the link.
	let catalogId = $state(initial?.catalogId ?? catalogSnapshot?.catalogId);

	// Price — same vocabulary as the cafe session form: symbol + decimal
	// input + sticky currency select in the field's action slot.
	const initialPriceText = untrack(() =>
		initial?.priceCents != null
			? formatPrice(initial.priceCents, initial.priceCurrency ?? 'THB').replace(/^[^\d]+/, '')
			: ''
	);
	let priceText = $state(initialPriceText);
	// Tins are priced in THB or Yen only (the two currencies actually used).
	// Preserve any other currency an existing tin was saved with, so editing an
	// older record never silently rewrites its currency.
	const tinCurrencies = (() => {
		const codes = new Set(['THB', 'JPY']);
		if (initial?.priceCurrency) codes.add(initial.priceCurrency);
		return CURRENCIES.filter((c) => codes.has(c.code));
	})();
	let currencyCode = $state<string>(
		initial?.priceCurrency ?? (['THB', 'JPY'].includes(readCurrency()) ? readCurrency() : 'THB')
	);
	const currency = $derived(getCurrency(currencyCode));
	const priceCents = $derived(parsePrice(priceText, currencyCode));

	// Photo — device-local blob (never synced). `photoBlob` holds the pending
	// image; `photoRemoved` marks an explicit removal in edit mode.
	let photoBlob = $state<Blob | null>(null);
	let photoRemoved = $state(false);
	let photoBusy = $state(false);
	let photoPreview = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement>();

	// Edit mode: load the existing photo for preview.
	onMount(async () => {
		if (isEdit && initial) {
			const existing = await repository.getTinPhoto(initial.id);
			if (existing) photoBlob = existing;
		}
	});

	// Object-URL lifecycle for the preview.
	$effect(() => {
		if (photoBlob) {
			const url = URL.createObjectURL(photoBlob);
			photoPreview = url;
			return () => URL.revokeObjectURL(url);
		}
		photoPreview = null;
	});

	async function onPhotoChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		photoBusy = true;
		error = null;
		try {
			const stored = await downscalePhoto(file);
			photoBlob = stored;
			photoRemoved = false;
			// The stored photo is a reference image; small print (the maker's mark,
			// the net weight) reads better from a larger copy, which is thrown away.
			if (canScan) {
				const reading = await downscalePhoto(file, READING_EDGE).catch(() => stored);
				// Making that copy takes a moment. If the photo was removed or
				// replaced meanwhile, this one is no longer the tin's photo.
				if (photoBlob === stored) void scanLabel(reading);
			}
		} catch (err) {
			// The browser's own words ("The source image could not be decoded")
			// name the mechanism, not the problem.
			console.warn('[tin] photo not readable:', err);
			error = 'That file is not a photo this app can read. Try a JPEG, PNG or HEIC.';
		} finally {
			photoBusy = false;
			input.value = ''; // allow re-picking the same file
		}
	}

	function removePhoto() {
		photoBlob = null;
		photoRemoved = true;
		// The reading belonged to that photo. Whatever it filled in stays.
		scanRun++;
		scan = null;
	}

	// ── Label scan ────────────────────────────────────────────────────────
	// A photo of the tin is read on the device and matched against the catalog
	// ($lib/catalog/label-match.ts). Native only: the web has no text recogniser,
	// so there the photo is just a photo and none of this renders.
	//
	// It fills the FORM, never the database. On a new tin nobody has typed into,
	// a confident match is applied straight away (with Undo); anywhere it could
	// overwrite something — an edit, a form already begun — it asks first. Either
	// way nothing is recorded until Save.
	type Filled = {
		name: string;
		maker: string;
		grade: string;
		region: string;
		cultivar: string;
		weightGrams: number;
		catalogId: string | undefined;
	};
	type Scan =
		| { status: 'reading' }
		| { status: 'nothing' }
		| { status: 'read'; read: LabelRead; applied?: CatalogEntry; undo?: Filled };

	const canScan = isNative;
	const READING_EDGE = 2048;
	let scan = $state<Scan | null>(null);
	// Bumped by every new scan and by removing the photo, so a slow reading of a
	// photo that is no longer the photo cannot land on the form.
	let scanRun = 0;

	async function scanLabel(photo: Blob) {
		if (!canScan) return;
		const run = ++scanRun;
		scan = { status: 'reading' };
		const lines = await recognizeLabel(photo);
		if (run !== scanRun) return;
		if (lines === null) {
			// No recogniser here (the web) — canScan already keeps us out of this.
			scan = null;
			return;
		}
		const read = readLabel(lines);
		if (isEmptyRead(read)) {
			scan = { status: 'nothing' };
			return;
		}
		scan = { status: 'read', read };
		const untouched = !isEdit && name.trim() === '' && maker.trim() === '';
		// A product reached with one character misread is offered, never applied:
		// "probably" is not good enough to fill a form unasked.
		if (untouched && !read.approximate) applyRead(read, read.entry);
	}

	/** Put a reading on the form: the product if there is one, and whatever else
	 *  the label gave (its maker, its weight). Remembers what was there, for Undo. */
	function applyRead(read: LabelRead, entry: CatalogEntry | undefined) {
		// Keep the FIRST snapshot: picking a product after the maker and weight
		// were filled must still undo back to the form as it was before the scan.
		const earlier = scan?.status === 'read' ? scan.undo : undefined;
		const undo: Filled = earlier ?? {
			name,
			maker,
			grade,
			region,
			cultivar,
			weightGrams,
			catalogId
		};
		if (entry) {
			const snap = snapshotForTin(entry);
			name = snap.name;
			maker = snap.maker;
			grade = snap.grade;
			region = snap.region;
			cultivar = snap.cultivar ?? '';
			catalogId = snap.catalogId;
		} else {
			if (read.brand && maker.trim() === '') maker = getBrand(read.brand).name;
			if (read.region) region = read.region;
		}
		if (read.weightGrams !== undefined) weightGrams = read.weightGrams;
		scan = { status: 'read', read, applied: entry, undo };
	}

	/** A tin the catalog does not know: take its name as printed. Whatever else
	 *  the label gave goes with it, and it is one Undo like any other. */
	function useName(read: LabelRead, text: string) {
		applyRead(read, undefined);
		name = text;
		catalogId = undefined;
	}

	function undoScan() {
		if (scan?.status !== 'read' || !scan.undo) return;
		const was = scan.undo;
		name = was.name;
		maker = was.maker;
		grade = was.grade;
		region = was.region;
		cultivar = was.cultivar;
		weightGrams = was.weightGrams;
		catalogId = was.catalogId;
		// Back to the offer, so the reading can still be taken after all.
		scan = { status: 'read', read: scan.read };
	}

	function dismissScan() {
		scan = null;
	}

	/** "Marukyu Kōyamaen · Ceremonial · Uji · 30 g" — what Use this would fill. */
	function describe(entry: CatalogEntry, grams: number | undefined): string {
		return [
			getBrand(entry.brand).name,
			GRADE_LABELS[entry.grade],
			REGION_LABELS[entry.region],
			grams !== undefined ? `${grams} g` : null
		]
			.filter(Boolean)
			.join(' · ');
	}

	// ── Catalog link ──────────────────────────────────────────────────────
	// The same matcher the label scan uses, pointed at what was typed.
	const linked = $derived(catalogId ? getCatalogEntry(catalogId) : undefined);
	const typedMatch = $derived.by(() => {
		if (catalogId || scan) return undefined; // linked already, or the scan card is speaking
		const entry = readLabel([name, maker]).entry;
		if (!entry) return undefined;
		// A maker was typed and it is somebody else: the name is a coincidence.
		if (maker.trim() !== '' && readLabel([maker]).brand !== entry.brand) return undefined;
		return entry;
	});
	function linkCatalog(entry: CatalogEntry) {
		catalogId = entry.id;
		if (maker.trim() === '') maker = getBrand(entry.brand).name;
	}
	function unlinkCatalog() {
		catalogId = undefined;
	}

	let saving = $state(false);
	let error = $state<string | null>(null);

	const gradeOpts = Object.entries(GRADE_LABELS).map(([value, label]) => ({ value, label }));
	const regionOpts = Object.entries(REGION_LABELS).map(([value, label]) => ({ value, label }));

	const canSave = $derived(name.trim().length > 0 && weightGrams > 0);

	async function save() {
		if (!canSave || saving) return;
		saving = true;
		error = null;
		try {
			const now = nowIso();
			const finalCultivar = cultivar.trim() || undefined;

			const next: Tin = {
				id: initial?.id ?? newId(),
				name: name.trim(),
				maker: maker.trim(),
				grade: grade as Grade,
				region: region as Region,
				cultivar: finalCultivar,
				// Harvest date is no longer collected (often unknown); preserve any
				// value an existing tin already had so editing doesn't wipe it.
				harvestDate: initial?.harvestDate,
				weightGrams,
				openedAt: openedAt || undefined,
				archived: initial?.archived ?? false,
				createdAt: initial?.createdAt ?? now,
				updatedAt: now,
				catalogId,
				// Both together or neither — same rule as CafeSession's price.
				priceCents: priceCents > 0 ? priceCents : undefined,
				priceCurrency: priceCents > 0 ? currencyCode : undefined,
				notes: notes.trim() || undefined
			};

			await repository.saveTin(next);
			if (priceCents > 0) writeCurrency(currencyCode); // sticky for next time

			// Photo persists locally, keyed by the tin id (new mode gets the
			// freshly generated id here). The tin itself is already saved above,
			// so a photo-storage failure (e.g. IndexedDB QuotaExceededError on a
			// near-full device) must NOT be reported as a total save failure —
			// swallow it and carry on to the saved tin, photo-less.
			if (photoBlob && !photoRemoved) {
				try {
					await repository.setTinPhoto(next.id, photoBlob);
				} catch (photoErr) {
					// The tin IS saved, so this is not a save failure — but the photo
					// is gone and only a console.warn said so, which nobody sees. Tell
					// the user here instead of navigating away as if it worked.
					console.warn('[tin] photo not stored (tin was saved):', photoErr);
					error =
						'Saved, but the photo could not be stored — your device may be out of space. Edit the tin to try adding it again.';
					saving = false;
					return;
				}
			} else if (photoRemoved && isEdit) {
				await repository.deleteTinPhoto(next.id);
			}

			// If we arrived here from a session form's "Create new tin" flow,
			// return there with ?tinId= so the form can auto-select the new
			// tin and restore the draft.
			if (!isEdit && urlReturnTo) {
				const sep = urlReturnTo.includes('?') ? '&' : '?';
				await goto(`${urlReturnTo}${sep}tinId=${encodeURIComponent(next.id)}`);
				return;
			}
			await goto(isEdit ? `/tins/${next.id}` : '/tins');
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save the tin.';
			saving = false;
		}
	}

	function setOpenedNow() {
		openedAt = nowIso();
	}

	function clearOpened() {
		openedAt = '';
	}

	const openedLabel = $derived(
		openedAt
			? new Date(openedAt).toLocaleDateString(undefined, {
					day: 'numeric',
					month: 'short',
					year: 'numeric'
				})
			: 'Not opened yet'
	);
</script>

<main class="duo-flow mx-auto max-w-md px-6 pt-page pb-28">
	<a
		href={!isEdit && urlReturnTo ? urlReturnTo : isEdit ? `/tins/${initial?.id}` : '/tins'}
		class="font-mono text-[11px] tracking-[0.10em] text-muted uppercase hover:text-ink"
	>
		← back
	</a>

	<div class="mt-8">
		<Eyebrow>{isEdit ? 'Edit tin' : 'New tin'}</Eyebrow>
		<div class="mt-2">
			<Display size="l">{isEdit ? 'Edit' : 'Add a tin'}</Display>
		</div>
	</div>

	<Hairline class="my-7" />

	<!-- Label scan (native only). The offer while there is no photo, then a card
	     saying what the label gave. See the script block for the rules. -->
	{#if canScan}
		{#if scan}
			<div
				class="scan-card mb-7 rounded-[14px] border-[0.5px] border-rule bg-tea-wash px-4 py-4"
				role="status"
				aria-live="polite"
			>
				{#if scan.status === 'reading'}
					<Mono size="meta" tone="muted">Reading the label…</Mono>
				{:else if scan.status === 'nothing'}
					<Eyebrow>From the label</Eyebrow>
					<p class="mt-2 font-body text-[15px] text-ink">Nothing on it could be read.</p>
					<p class="mt-1 font-body text-[13px] text-muted italic">
						Try the side with the printed name, square on and in even light. The photo is kept
						either way.
					</p>
					<div class="mt-3 flex gap-2">
						<Button variant="bordered" size="medium" onclick={() => fileInput?.click()}>
							Try another photo
						</Button>
						<Button variant="plain" size="medium" onclick={dismissScan}>Dismiss</Button>
					</div>
				{:else}
					{@const read = scan.read}
					{@const product = scan.applied ?? read.entry}
					<Eyebrow>
						{scan.undo
							? 'Filled from the label'
							: read.approximate
								? 'Probably'
								: 'The label reads'}
					</Eyebrow>
					{#if product}
						<div class="mt-2 flex flex-wrap items-baseline gap-x-2.5">
							<Display size="m" as="div">{product.name}</Display>
							{#if product.kanji}
								<span class="font-body text-[17px] text-muted" lang="ja">{product.kanji}</span>
							{/if}
						</div>
						<div class="mt-1.5">
							<Mono size="meta" tone="muted">{describe(product, read.weightGrams)}</Mono>
						</div>
					{:else}
						<p class="mt-2 font-body text-[15px] text-ink">
							{#if read.brand}
								Made by {getBrand(read.brand).name}{read.weightGrams !== undefined
									? `, ${read.weightGrams} g`
									: ''}.
							{:else if read.weightGrams !== undefined}
								{read.weightGrams} g, but not which matcha it is.
							{:else if read.candidates.length > 0}
								More than one matcha by this name.
							{:else}
								The label was read, but not which matcha it is.
							{/if}
						</p>
						{#if read.candidates.length > 0}
							<p class="mt-1 font-body text-[13px] text-muted italic">Which one is it?</p>
							<!-- A maker's list can run to dozens (Kanbayashi: 34). It scrolls inside
							     the card rather than pushing the form off the screen. -->
							<div class="mt-2.5 flex max-h-64 flex-wrap gap-2 overflow-y-auto overscroll-contain">
								{#each read.candidates as c (c.id)}
									<button
										type="button"
										onclick={() => applyRead(read, c)}
										class="flex min-h-11 items-baseline gap-1.5 rounded-full border-[0.5px] border-rule bg-card px-3.5 py-2 text-left hover:border-tea"
									>
										<span class="font-mono text-[12px] text-ink">{c.name}</span>
										{#if c.kanji}
											<span class="font-body text-[12px] text-muted" lang="ja">{c.kanji}</span>
										{/if}
										{#if !read.brand}
											<span class="font-mono text-[11px] text-muted">
												· {getBrand(c.brand).shortName}
											</span>
										{/if}
									</button>
								{/each}
							</div>
						{/if}
						{#if read.nameCandidates.length > 0}
							<p class="mt-3 font-body text-[13px] text-muted italic">
								{read.candidates.length > 0
									? "Not one of these? Use the label's own words as the name:"
									: "Not in the catalog. Use the label's own words as the name:"}
							</p>
							<div class="mt-2.5 flex flex-wrap gap-2">
								{#each read.nameCandidates as text (text)}
									<button
										type="button"
										onclick={() => useName(read, text)}
										aria-pressed={name === text}
										class="min-h-11 rounded-full border-[0.5px] px-3.5 py-2 font-body text-[15px] text-ink hover:border-tea {name ===
										text
											? 'border-tea bg-card'
											: 'border-rule'}"
										lang="ja"
									>
										{text}
									</button>
								{/each}
							</div>
						{/if}
					{/if}
					<div class="mt-3 flex gap-2">
						{#if scan.undo}
							<Button variant="bordered" size="medium" onclick={undoScan}>Undo</Button>
						{:else if product}
							<Button variant="tea" size="medium" onclick={() => applyRead(read, product)}>
								Use this
							</Button>
						{/if}
						<Button variant="plain" size="medium" onclick={dismissScan}>
							{scan.undo ? 'Done' : 'Dismiss'}
						</Button>
					</div>
				{/if}
			</div>
		{:else if !photoPreview}
			<button
				type="button"
				onclick={() => fileInput?.click()}
				disabled={photoBusy}
				class="mb-7 flex w-full items-center gap-3.5 rounded-[14px] border-[0.5px] border-tea bg-tea-wash px-4 py-3.5 text-left transition-opacity hover:opacity-90 disabled:opacity-60"
			>
				<svg
					width="22"
					height="22"
					viewBox="0 0 22 22"
					fill="none"
					stroke="currentColor"
					stroke-width="1.4"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="shrink-0 text-tea"
					aria-hidden="true"
				>
					<path
						d="M3 7V5a2 2 0 0 1 2-2h2M15 3h2a2 2 0 0 1 2 2v2M19 15v2a2 2 0 0 1-2 2h-2M7 19H5a2 2 0 0 1-2-2v-2"
					/>
					<path d="M7 8.5h8M7 11h8M7 13.5h5" />
				</svg>
				<span class="flex flex-col gap-0.5">
					<span class="font-mono text-[11px] font-medium tracking-[0.14em] text-tea uppercase">
						{photoBusy ? 'Reading…' : 'Scan the tin'}
					</span>
					<span class="font-body text-[13px] text-muted italic">
						Photograph the label and the form fills itself.
					</span>
				</span>
			</button>
		{/if}
	{/if}

	<Field label="Name">
		<input
			type="text"
			bind:value={name}
			placeholder="Eiju"
			class="w-full font-display text-[22px] text-ink italic placeholder:text-muted"
		/>
	</Field>

	<Field label="Maker">
		<input
			type="text"
			bind:value={maker}
			placeholder="Marukyu Kōyamaen"
			class="w-full font-body text-[16px] text-ink placeholder:text-muted"
		/>
	</Field>

	<!-- The catalog link, made visible. It drives the palate chart and the
	     "tried" marks, and until now it could only be set by arriving from the
	     catalog: a tin typed by hand — every tin a first run produces — never had
	     one, and nothing on this form said so or offered to fix it. -->
	{#if linked}
		<div class="catalog-link mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
			<Mono size="meta" tone="muted">
				In the catalog as {linked.name}{linked.kanji ? ` ${linked.kanji}` : ''}
			</Mono>
			<button
				type="button"
				onclick={unlinkCatalog}
				class="min-h-8 font-mono text-[11px] tracking-[0.10em] text-muted uppercase hover:text-ink"
			>
				Unlink
			</button>
		</div>
	{:else if typedMatch}
		<div class="catalog-link mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
			<Mono size="meta" tone="muted">
				The catalog has {typedMatch.name}{typedMatch.kanji ? ` ${typedMatch.kanji}` : ''} by
				{getBrand(typedMatch.brand).shortName}
			</Mono>
			<button
				type="button"
				onclick={() => linkCatalog(typedMatch)}
				class="min-h-8 font-mono text-[11px] tracking-[0.10em] text-tea uppercase hover:text-ink"
			>
				Link it
			</button>
		</div>
	{/if}

	<Field label="Grade">
		<div class="mt-2">
			<Segmented options={gradeOpts} bind:value={grade} />
		</div>
	</Field>

	<Field label="Region">
		<div class="mt-2">
			<ChipGroup options={regionOpts} bind:value={region} />
		</div>
	</Field>

	<Field label="Cultivar">
		{#snippet action()}
			<Mono size="meta" tone="faint">optional</Mono>
		{/snippet}
		<input
			type="text"
			bind:value={cultivar}
			placeholder="Yabukita, Asahi, …"
			class="w-full font-body text-[15px] text-ink placeholder:text-muted"
		/>
		<div class="mt-2 flex flex-wrap gap-2">
			{#each SUGGESTED_CULTIVARS as c (c)}
				<button
					type="button"
					onclick={() => (cultivar = c)}
					class="rounded-full border-[0.5px] border-rule px-2.5 py-1 font-mono text-[11px] text-muted hover:text-ink"
				>
					{c}
				</button>
			{/each}
		</div>
	</Field>

	<Field label="Weight">
		<Stepper bind:value={weightGrams} min={5} max={500} step={5} unit="g" ariaLabel="Weight" />
	</Field>

	<!-- Price — parity with the coffee app's bag recording. Same input
	     vocabulary as the cafe session form; currency select in the action
	     slot, sticky via chawan:currency. -->
	<Field label="Price">
		{#snippet action()}
			<!-- The forms reset draws its chevron as a background image. With no room
			     kept for it, it sat on top of the letters ("THB" read as "T⌄HB"); the
			     padding and position here put it beside them. -->
			<select
				bind:value={currencyCode}
				class="bg-transparent bg-[length:14px_14px] bg-[position:right_center] bg-no-repeat py-1 pr-4 pl-0 font-mono text-[10.5px] font-medium tracking-[0.14em] text-muted uppercase hover:text-ink"
				aria-label="Currency"
			>
				{#each tinCurrencies as c (c.code)}
					<option value={c.code}>{c.code}</option>
				{/each}
			</select>
		{/snippet}
		<div class="flex items-baseline gap-2">
			<span class="font-mono text-[32px] leading-none text-muted">{currency.symbol}</span>
			<input
				type="text"
				inputmode="decimal"
				bind:value={priceText}
				placeholder={currency.decimals === 0 ? '0' : '0.00'}
				autocomplete="off"
				class="w-full font-mono text-[32px] leading-none text-ink tabular-nums placeholder:text-muted"
			/>
		</div>
	</Field>

	<Field label="Opened">
		{#snippet action()}
			{#if openedAt}
				<button
					type="button"
					onclick={clearOpened}
					class="font-mono text-[11px] tracking-[0.10em] text-muted uppercase hover:text-ink"
				>
					clear
				</button>
			{:else}
				<button
					type="button"
					onclick={setOpenedNow}
					class="font-mono text-[11px] tracking-[0.10em] text-tea uppercase"
				>
					open now
				</button>
			{/if}
		{/snippet}
		<Mono size="m" tone={openedAt ? 'ink' : 'faint'}>{openedLabel}</Mono>
	</Field>

	<Field label="Notes">
		{#snippet action()}
			<Mono size="meta" tone="faint">optional</Mono>
		{/snippet}
		<textarea
			bind:value={notes}
			rows="3"
			placeholder="Source, first impressions, provenance…"
			class="w-full font-body text-[15px] text-ink italic placeholder:text-muted"
		></textarea>
	</Field>

	<!-- Photo — stays on this device (it IS carried in the JSON backup, which is
	     its only escape hatch; see db/backup.ts). -->
	<Field label="Photo" hairline={false}>
		{#snippet action()}
			<Mono size="meta" tone="muted">optional · stays on this device</Mono>
		{/snippet}

		<input
			bind:this={fileInput}
			type="file"
			accept="image/*"
			onchange={onPhotoChange}
			class="hidden"
		/>

		{#if photoPreview}
			<!-- Replace/remove sit ON the photo as over-media glass, matching the
			     coffee sibling. The whole image is no longer one big button: a
			     screen-reader user got a single "Replace photo" control with no way
			     to remove, and the remove action was a 11px text link in the field
			     header, far from the thing it acts on. -->
			<div class="relative overflow-hidden rounded-[14px] border-[0.5px] border-hairline">
				<img
					src={photoPreview}
					alt="{name || 'Tin'} photo"
					class="aspect-[4/3] w-full object-cover"
				/>
				<div class="absolute top-2 right-2 flex gap-1.5">
					{#if canScan}
						<Button
							variant="glassScrim"
							size="medium"
							iconOnly
							onclick={() => photoBlob && scanLabel(photoBlob)}
							disabled={photoBusy || scan?.status === 'reading'}
							label="Read the label"
							title="Read the label"
						>
							<svg
								width="16"
								height="16"
								viewBox="0 0 22 22"
								fill="none"
								stroke="currentColor"
								stroke-width="1.8"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path
									d="M3 7V5a2 2 0 0 1 2-2h2M15 3h2a2 2 0 0 1 2 2v2M19 15v2a2 2 0 0 1-2 2h-2M7 19H5a2 2 0 0 1-2-2v-2"
								/>
								<path d="M7 8.5h8M7 11h8M7 13.5h5" />
							</svg>
						</Button>
					{/if}
					<Button
						variant="glassScrim"
						size="medium"
						iconOnly
						onclick={() => fileInput?.click()}
						disabled={photoBusy}
						label="Replace photo"
						title="Replace"
					>
						<svg
							width="16"
							height="16"
							viewBox="0 0 16 16"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
							<path d="M13.5 2.5V5H11" />
						</svg>
					</Button>
					<Button
						variant="glassScrim"
						size="medium"
						iconOnly
						onclick={removePhoto}
						label="Remove photo"
						title="Remove"
						class="hover:!bg-danger"
					>
						<svg
							width="16"
							height="16"
							viewBox="0 0 16 16"
							fill="none"
							stroke="currentColor"
							stroke-width="1.6"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M4 4l8 8M12 4l-8 8" />
						</svg>
					</Button>
				</div>
			</div>
		{:else}
			<button
				type="button"
				onclick={() => fileInput?.click()}
				disabled={photoBusy}
				class="w-full rounded-[14px] border-[0.5px] border-rule py-6 text-center font-mono text-[11px] tracking-[0.10em] text-muted uppercase transition-colors hover:text-ink disabled:opacity-50"
			>
				{photoBusy ? 'Reading…' : '+ Add a photo'}
			</button>
		{/if}
	</Field>

	{#if error}
		<div class="mt-6 rounded-[14px] border-[0.5px] border-danger bg-tea-wash px-4 py-3">
			<Mono size="meta" tone="ink">{error}</Mono>
		</div>
	{/if}

	<div class="mt-8">
		<PrimaryButton onclick={save} disabled={!canSave || saving}>
			{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Save tin'}
		</PrimaryButton>
	</div>
</main>
