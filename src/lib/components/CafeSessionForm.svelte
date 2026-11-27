<script lang="ts">
	// Cafe session form — used by both /sessions/new/cafe (no prop) and
	// /sessions/[id]/edit (with the session prop set). Same shape as
	// PersonalSessionForm but with cafe-specific fields.

	import { onMount, untrack } from 'svelte';
	import { slide } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { repository } from '$lib/db/repository';
	import {
		MILK_LABELS,
		REGION_LABELS,
		isCafe,
		newId,
		nowIso,
		type CafeSession,
		type Milk,
		type Region,
		type Style,
		type Tin
	} from '$lib/db/types';
	import {
		CURRENCIES,
		formatPrice,
		getCurrency,
		parsePrice,
		readCurrency,
		writeCurrency
	} from '$lib/sessions/currency';

	import { brewTimeFromInput, isoToLocal, latestLocal } from '$lib/sessions/brew-time';
	import Eyebrow from './Eyebrow.svelte';
	import Display from './Display.svelte';
	import Mono from './Mono.svelte';
	import Hairline from './Hairline.svelte';
	import Field from './Field.svelte';
	import LoadError from './LoadError.svelte';
	import { confirmSheet } from '$lib/confirm.svelte';
	import Segmented from './Segmented.svelte';
	import ChipGroup from './ChipGroup.svelte';
	import Rating from './Rating.svelte';
	import PrimaryButton from './PrimaryButton.svelte';

	let {
		session
	}: {
		session?: CafeSession;
	} = $props();

	const initial = untrack(() => session);
	const isEdit = initial !== undefined;

	// Format the initial price as "7.50" / "600" so the input shows it.
	const initialPriceText =
		initial?.priceCents != null
			? formatPrice(initial.priceCents, initial.priceCurrency ?? 'THB').replace(/^[^\d]+/, '')
			: '';

	let cafeName = $state(initial?.cafeName ?? '');
	let maker = $state(initial?.maker ?? '');
	let region = $state<string>(initial?.region ?? 'uji');
	let style = $state<string>(initial?.style ?? 'usucha');
	let milk = $state<string>(initial?.milk ?? '');
	let priceText = $state(initialPriceText);
	let currencyCode = $state<string>(initial?.priceCurrency ?? 'THB');
	let rating = $state(initial?.rating ?? 0);
	let notes = $state(initial?.notes ?? '');
	let brewedAt = $state(initial?.brewedAt ?? nowIso());
	let editingTime = $state(false);

	let cafeSessions = $state<CafeSession[]>([]);
	let tins = $state<Tin[]>([]);
	let loaded = $state(false);
	let loadError = $state<string | null>(null);
	let saving = $state(false);
	let error = $state<string | null>(null);

	const styleOpts = [
		{ value: 'usucha', label: 'Clear' },
		{ value: 'latte', label: 'Latte' }
	];
	const milkOpts = Object.entries(MILK_LABELS).map(([value, label]) => ({ value, label }));
	const regionOpts = Object.entries(REGION_LABELS).map(([value, label]) => ({ value, label }));

	const uniqueCafeNames = $derived.by(() => {
		const set = new Set<string>();
		for (const s of cafeSessions) if (s.cafeName) set.add(s.cafeName);
		return Array.from(set).sort();
	});

	const uniqueMakers = $derived.by(() => {
		const set = new Set<string>();
		for (const t of tins) if (t.maker) set.add(t.maker);
		for (const s of cafeSessions) if (s.maker) set.add(s.maker);
		return Array.from(set).sort();
	});

	const currency = $derived(getCurrency(currencyCode));
	const priceCents = $derived(parsePrice(priceText, currencyCode));

	const blocker = $derived(
		cafeName.trim().length === 0
			? 'Name the cafe to save.'
			: style === 'latte' && !milk
				? 'Choose a milk to save a latte.'
				: null
	);
	const canSave = $derived(cafeName.trim().length > 0 && !!region && (style !== 'latte' || !!milk));

	onMount(async () => {
		if (!isEdit) currencyCode = readCurrency();
		// try/catch/finally, matching the list routes: `loaded = true` used to sit
		// after the awaits, so an IndexedDB failure (private mode, evicted store)
		// left the form on "Loading…" forever with no way back.
		try {
			const [allSessions, allTins] = await Promise.all([
				repository.listSessions(),
				repository.listTins()
			]);
			cafeSessions = allSessions.filter(isCafe);
			tins = allTins;
		} catch (e) {
			loadError = e instanceof Error ? e.message : 'Could not open your log.';
		} finally {
			loaded = true;
		}
	});

	const brewedAtLocal = $derived(isoToLocal(brewedAt));

	// Cleared field: keep the time we had. Future time: brought back to now.
	// (See $lib/sessions/brew-time.ts.) The field is re-synced either way, so it
	// never goes on showing a value the form did not take.
	function onTimeChange(e: Event) {
		const target = e.currentTarget as HTMLInputElement;
		brewedAt = brewTimeFromInput(target.value) ?? brewedAt;
		target.value = isoToLocal(brewedAt);
	}

	const timeLabel = $derived.by(() => {
		const d = new Date(brewedAt);
		const now = new Date();
		const pad = (n: number) => String(n).padStart(2, '0');
		const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
		const sameDay = d.toDateString() === now.toDateString();
		const drift = Math.abs(d.getTime() - now.getTime());
		if (sameDay && drift < 60_000) return `NOW · ${hm}`;
		if (sameDay) return `TODAY · ${hm}`;
		const day = d
			.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
			.toUpperCase();
		return `${day} · ${hm}`;
	});

	async function save() {
		if (!canSave || saving) return;
		saving = true;
		error = null;
		try {
			const now = nowIso();
			const next: CafeSession = {
				id: initial?.id ?? newId(),
				kind: 'cafe',
				brewedAt,
				style: style as Style,
				cafeName: cafeName.trim(),
				maker: maker.trim() || undefined,
				region: region as Region,
				priceCents: priceCents > 0 ? priceCents : undefined,
				priceCurrency: priceCents > 0 ? currencyCode : undefined,
				milk: style === 'latte' ? (milk as Milk) : undefined,
				rating: rating || undefined,
				notes: notes.trim() || undefined,
				createdAt: initial?.createdAt ?? now,
				updatedAt: now
			};
			await repository.saveSession(next);
			writeCurrency(currencyCode);
			await goto(isEdit ? `/sessions/${next.id}` : '/');
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save the session.';
			saving = false;
		}
	}

	async function deleteSession() {
		if (!isEdit || !initial || saving) return;
		const ok = await confirmSheet({
			title: 'Delete this session?',
			body: 'You can put it back from Settings, under Recently deleted.',
			verb: 'Delete session'
		});
		if (!ok) return;
		saving = true;
		error = null;
		try {
			await repository.deleteSession(initial.id);
			await goto('/sessions');
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not delete the session.';
			saving = false;
		}
	}

	const backHref = $derived(isEdit ? `/sessions/${initial?.id}` : '/sessions/new');
</script>

<main class="duo-flow mx-auto max-w-md px-6 pt-page pb-28">
	<a
		href={backHref}
		class="font-mono text-[11px] tracking-[0.10em] text-muted uppercase hover:text-ink"
	>
		← back
	</a>

	<div class="mt-8">
		<Eyebrow>{isEdit ? 'Edit session' : 'New session'}</Eyebrow>
		<div class="mt-2">
			<Display size="l">{isEdit ? 'Edit' : 'Cafe'}</Display>
		</div>
	</div>

	<div class="mt-3">
		{#if !editingTime}
			<button
				type="button"
				onclick={() => (editingTime = true)}
				class="font-mono text-[10.5px] font-medium tracking-[0.14em] text-tea uppercase hover:text-ink"
				aria-label="Edit brew time"
			>
				{timeLabel} <span class="ml-1 text-muted">↗</span>
			</button>
		{:else}
			<div class="field-wrapper flex items-center gap-3">
				<input
					type="datetime-local"
					value={brewedAtLocal}
					max={latestLocal()}
					aria-label="Brew time"
					onchange={onTimeChange}
					class="font-mono text-[14px] text-ink"
				/>
				<button
					type="button"
					onclick={() => (editingTime = false)}
					class="font-mono text-[10.5px] tracking-[0.10em] text-tea uppercase hover:text-ink"
				>
					done
				</button>
			</div>
		{/if}
	</div>

	<Hairline class="my-7" />

	{#if loadError}
		<LoadError
			onretry={() => location.reload()}
			message="Couldn't open your log — local storage may be blocked."
		/>
	{:else if !loaded}
		<div class="mt-8 text-center">
			<Mono size="meta" tone="muted">Loading…</Mono>
		</div>
	{:else}
		<Field label="Cafe">
			<input
				type="text"
				list="cafe-names"
				bind:value={cafeName}
				placeholder="Stonemill"
				autocomplete="off"
				class="w-full font-display text-[22px] text-ink italic placeholder:text-muted"
			/>
			<datalist id="cafe-names">
				{#each uniqueCafeNames as name (name)}
					<option value={name}></option>
				{/each}
			</datalist>
		</Field>

		<Field label="Matcha brand">
			{#snippet action()}
				<Mono size="meta" tone="faint">optional</Mono>
			{/snippet}
			<input
				type="text"
				list="maker-names"
				bind:value={maker}
				placeholder="Marukyu Kōyamaen"
				autocomplete="off"
				class="w-full font-body text-[15px] text-ink placeholder:text-muted"
			/>
			<datalist id="maker-names">
				{#each uniqueMakers as name (name)}
					<option value={name}></option>
				{/each}
			</datalist>
		</Field>

		<Field label="Region">
			<div class="mt-2">
				<ChipGroup options={regionOpts} bind:value={region} />
			</div>
		</Field>

		<Field label="Style">
			<div class="mt-2">
				<Segmented options={styleOpts} bind:value={style} />
			</div>
		</Field>

		{#if style === 'latte'}
			<div transition:slide={{ duration: 180 }}>
				<Field label="Milk">
					<div class="mt-2">
						<ChipGroup options={milkOpts} bind:value={milk} />
					</div>
				</Field>
			</div>
		{/if}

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
					{#each CURRENCIES as c (c.code)}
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

		<Field label="Rating">
			<div class="mt-2">
				<Rating bind:value={rating} interactive size={26} />
			</div>
		</Field>

		<Field label="Notes" hairline={false}>
			<textarea
				bind:value={notes}
				rows="3"
				placeholder="How was it?"
				class="w-full font-body text-[15px] text-ink italic placeholder:text-muted"
			></textarea>
		</Field>

		{#if error}
			<div class="mt-6 rounded-[14px] border-[0.5px] border-danger bg-tea-wash px-4 py-3">
				<Mono size="meta" tone="ink">{error}</Mono>
			</div>
		{/if}

		<div class="mt-8">
			<PrimaryButton onclick={save} disabled={!canSave || saving}>
				{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Save session'}
			</PrimaryButton>
			<!-- A greyed-out Save with no reason given is a dead end. -->
			{#if blocker}
				<p class="mt-3 text-center font-mono text-[11px] text-muted" role="status">{blocker}</p>
			{/if}
		</div>

		{#if isEdit}
			<div class="mt-6 text-center">
				<button
					type="button"
					onclick={deleteSession}
					disabled={saving}
					class="font-mono text-[11px] tracking-[0.10em] text-danger uppercase hover:opacity-80 disabled:opacity-40"
				>
					Delete session
				</button>
			</div>
		{/if}
	{/if}
</main>
