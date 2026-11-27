<script lang="ts">
	// Tin detail.
	// Hero: maker (eyebrow) + name (display XL italic) + grade/region/cultivar meta.
	// Then: consumption rail with per-session ticks + remaining + estimated bowls left.
	// Then: freshness signal (≤14d / ≤21d / >21d windows).
	// Then: sessions from this tin, newest first.
	// Then: archive / unarchive toggle.

	import { page } from '$app/state';
	import { repository } from '$lib/db/repository';
	import {
		GRADE_LABELS,
		REGION_LABELS,
		STYLE_LABELS,
		type PersonalSession,
		type Tin
	} from '$lib/db/types';
	import { tinFreshness, tinRemaining, bowlsLeftLabel } from '$lib/tins/compute';
	import { formatTimeAgo } from '$lib/sessions/compute';
	import { formatPrice } from '$lib/sessions/currency';

	import Eyebrow from '$lib/components/Eyebrow.svelte';
	import Display from '$lib/components/Display.svelte';
	import Mono from '$lib/components/Mono.svelte';
	import Hairline from '$lib/components/Hairline.svelte';
	import ConsumptionRail from '$lib/components/ConsumptionRail.svelte';
	import Rating from '$lib/components/Rating.svelte';
	import PrimaryButton from '$lib/components/PrimaryButton.svelte';
	import LoadError from '$lib/components/LoadError.svelte';

	// `undefined` = still loading; `null` = lookup completed and tin doesn't exist.
	let tin = $state<Tin | null | undefined>(undefined);
	let sessions = $state<PersonalSession[]>([]);
	let photoBlob = $state<Blob | null>(null);
	let photoUrl = $state<string | null>(null);
	let loadError = $state<string | null>(null);

	const id = $derived(page.params.id);

	async function load() {
		if (!id) return;
		try {
			loadError = null;
			const [t, s, photo] = await Promise.all([
				repository.getTin(id),
				repository.listSessionsByTin(id),
				repository.getTinPhoto(id)
			]);
			tin = t ?? null;
			// Newest first for the history list.
			sessions = s.slice().sort((a, b) => b.brewedAt.localeCompare(a.brewedAt));
			photoBlob = photo ?? null;
		} catch (e) {
			loadError = e instanceof Error ? e.message : 'Could not load this tin.';
		}
	}
	$effect(() => {
		if (id) load();
	});

	// Object-URL lifecycle for the photo.
	$effect(() => {
		if (photoBlob) {
			const url = URL.createObjectURL(photoBlob);
			photoUrl = url;
			return () => URL.revokeObjectURL(url);
		}
		photoUrl = null;
	});

	// harvestDate is stored as "YYYY-MM-01". new Date("YYYY-MM-DD") parses as UTC
	// midnight, which in a negative-UTC-offset zone shifts to the previous local
	// day — and since it's always day-01, that lands in the previous month. Parse
	// the parts and build a LOCAL date so the harvest month is always right.
	function harvestLabel(iso: string): string {
		const [y, m] = iso.split('-').map(Number);
		return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
			month: 'short',
			year: 'numeric'
		});
	}

	const remaining = $derived(tin ? tinRemaining(tin, sessions) : 0);
	const pct = $derived(tin ? 1 - remaining / tin.weightGrams : 0);
	const fresh = $derived(tin ? tinFreshness(tin, sessions) : null);

	// Per-session tick positions on the rail.
	// Each tick sits at the *cumulative* used / weight, oldest first.
	const ticks = $derived.by(() => {
		if (!tin || sessions.length === 0) return undefined;
		const asc = sessions.slice().reverse(); // sessions is desc; flip for cumulative
		const result: number[] = [];
		let used = 0;
		for (const s of asc) {
			used += s.powderGrams ?? 0;
			result.push(Math.min(1, used / tin.weightGrams));
		}
		return result;
	});

	// Freshness window per docs/design-handoff/flow-review.md §5.
	const freshLabel = $derived.by(() => {
		if (!fresh?.days && fresh?.days !== 0) return null;
		if (fresh.days <= 14) return { label: 'Open recently', tone: 'data' as const };
		if (fresh.days <= 21) return { label: 'Approaching window', tone: 'muted' as const };
		return { label: 'Past peak window', tone: 'faint' as const };
	});

	let busy = $state(false);

	async function archive() {
		if (!tin || busy) return;
		busy = true;
		// finally, not a trailing assignment: an uncaught throw here left the
		// button stuck on its in-flight label with no way to retry.
		try {
			await repository.archiveTin(tin.id);
			await load();
		} finally {
			busy = false;
		}
	}

	async function unarchive() {
		if (!tin || busy) return;
		busy = true;
		// finally, not a trailing assignment: an uncaught throw here left the
		// button stuck on its in-flight label with no way to retry.
		try {
			await repository.unarchiveTin(tin.id);
			await load();
		} finally {
			busy = false;
		}
	}
</script>

<main class="duo-flow mx-auto max-w-md px-6 pt-page pb-28">
	<a
		href="/tins"
		class="font-mono text-[11px] tracking-[0.10em] text-muted uppercase hover:text-ink"
	>
		← back
	</a>

	{#if loadError}
		<LoadError onretry={load} message="Couldn't load this tin — local storage may be blocked." />
	{:else if tin === undefined}
		<div class="mt-16 text-center">
			<Mono size="meta" tone="muted">Loading…</Mono>
		</div>
	{:else if tin === null}
		<div class="mt-16 text-center">
			<Display size="m">Tin not found.</Display>
			<div class="mt-6">
				<Mono size="meta" tone="muted">It may have been deleted.</Mono>
			</div>
		</div>
	{:else}
		<div class="mt-8 flex items-baseline justify-between gap-3">
			<div class="min-w-0 flex-1">
				<Eyebrow>{tin.maker || 'Unknown maker'}</Eyebrow>
				<div class="mt-2">
					<Display size="xl">{tin.name}</Display>
				</div>
			</div>
			<a
				href="/tins/{tin.id}/edit"
				class="font-mono text-[11px] tracking-[0.10em] text-muted uppercase hover:text-ink"
			>
				edit
			</a>
		</div>

		<div class="mt-3 flex flex-wrap gap-x-2">
			<Mono size="meta" tone="muted">{GRADE_LABELS[tin.grade]}</Mono>
			<Mono size="meta" tone="muted">· {REGION_LABELS[tin.region]}</Mono>
			{#if tin.cultivar}<Mono size="meta" tone="muted">· {tin.cultivar}</Mono>{/if}
			{#if tin.harvestDate}
				<Mono size="meta" tone="muted">
					· {harvestLabel(tin.harvestDate)}
				</Mono>
			{/if}
			{#if tin.priceCents != null}
				<Mono size="meta" tone="muted">
					· {formatPrice(tin.priceCents, tin.priceCurrency ?? 'THB')}
				</Mono>
			{/if}
			{#if tin.archived}
				<Mono size="meta" tone="faint">· archived</Mono>
			{/if}
		</div>

		<!-- Photo (device-local) -->
		{#if photoUrl}
			<img
				src={photoUrl}
				alt="{tin.name} tin"
				class="mt-5 aspect-[4/3] w-full rounded-[14px] border-[0.5px] border-hairline object-cover"
			/>
		{/if}

		<Hairline class="my-7" />

		<!-- Consumption rail -->
		<section>
			<Eyebrow>Consumption</Eyebrow>
			<div class="mt-3">
				<ConsumptionRail percent={pct} {ticks} />
			</div>
			<div class="mt-3 flex items-baseline justify-between">
				<div class="flex items-baseline gap-1.5">
					<Mono size="l" weight="light" tone="data">{remaining.toFixed(0)}</Mono>
					<Mono size="meta" tone="muted">g left</Mono>
				</div>
				<Mono size="meta" tone="muted">of {tin.weightGrams}g</Mono>
			</div>
			{#if fresh?.bowlsLeft != null}
				<div class="mt-1">
					<Mono size="meta" tone="muted"
						>{bowlsLeftLabel(fresh.bowlsLeft)}{fresh.bowlsLeft > 0
							? ' at your average use'
							: ''}</Mono
					>
				</div>
			{/if}
		</section>

		<!-- Freshness window — only when opened -->
		{#if tin.openedAt && fresh?.days != null}
			<Hairline class="my-7" />
			<section>
				<Eyebrow>Freshness</Eyebrow>
				<div class="mt-2 flex items-baseline justify-between gap-3">
					<Mono size="m" tone="ink">
						Opened {fresh.days === 0 ? 'today' : `${fresh.days}d ago`}
					</Mono>
					{#if freshLabel}
						<Mono size="meta" tone={freshLabel.tone}>{freshLabel.label}</Mono>
					{/if}
				</div>
			</section>
		{/if}

		<!-- Notes -->
		{#if tin.notes}
			<Hairline class="my-7" />
			<section>
				<Eyebrow>Notes</Eyebrow>
				<p class="mt-3 font-body text-[15px] leading-relaxed text-ink italic">
					{tin.notes}
				</p>
			</section>
		{/if}

		<!-- Sessions from this tin -->
		<Hairline class="my-7" />
		<section>
			<Eyebrow>From this tin · {sessions.length}</Eyebrow>
			{#if sessions.length === 0}
				<div class="mt-3">
					<Mono size="meta" tone="faint">No sessions yet. Brew one and it'll appear here.</Mono>
				</div>
			{:else}
				<ul class="mt-2 border-t border-hairline">
					{#each sessions as s (s.id)}
						<li>
							<a
								href="/sessions/{s.id}"
								class="-mx-6 block border-b border-hairline px-6 py-3 transition-colors hover:bg-surface"
							>
								<div class="flex items-baseline justify-between gap-3">
									<Mono size="meta" tone="muted"
										>{STYLE_LABELS[s.style]} · {formatTimeAgo(s.brewedAt)}</Mono
									>
									{#if s.rating}<Rating value={s.rating} size={6} />{/if}
								</div>
								<div class="mt-1">
									<Mono size="m" tone="ink">
										{s.powderGrams}g · {s.waterGrams}g · {s.waterTempC}°C
									</Mono>
								</div>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<!-- Archive / unarchive -->
		<Hairline class="my-7" />
		{#if tin.archived}
			<PrimaryButton kind="line" onclick={unarchive} disabled={busy}>
				{busy ? 'Restoring…' : 'Unarchive'}
			</PrimaryButton>
		{:else}
			<PrimaryButton kind="line" onclick={archive} disabled={busy}>
				{busy ? 'Archiving…' : 'Archive'}
			</PrimaryButton>
		{/if}
	{/if}
</main>
