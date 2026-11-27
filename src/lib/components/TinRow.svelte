<script lang="ts">
	// Tin list row: italic name + maker/region eyebrow + consumption rail + remaining.
	// Whole row is tappable (anchor) → /tins/[id].

	import type { PersonalSession, Tin } from '$lib/db/types';
	import { REGION_LABELS } from '$lib/db/types';
	import { tinFreshness, tinRemaining, bowlsLeftLabel } from '$lib/tins/compute';
	import Display from './Display.svelte';
	import Mono from './Mono.svelte';
	import ConsumptionRail from './ConsumptionRail.svelte';
	import { duo } from '$lib/split.svelte';

	let {
		tin,
		sessions = [],
		onselect,
		selected = false
	}: {
		tin: Tin;
		sessions?: PersonalSession[];
		/** See SessionRow: beside a preview pane a tap fills the pane. */
		onselect?: (id: string) => void;
		selected?: boolean;
	} = $props();

	function onclick(e: MouseEvent) {
		if (!onselect || !duo.split) return;
		e.preventDefault();
		onselect(tin.id);
	}

	const tinSessions = $derived(sessions.filter((s) => s.tinId === tin.id));
	const remaining = $derived(tinRemaining(tin, tinSessions));
	const pct = $derived(1 - remaining / tin.weightGrams);
	const fresh = $derived(tinFreshness(tin, tinSessions));
</script>

<a
	href="/tins/{tin.id}"
	{onclick}
	aria-current={selected ? 'true' : undefined}
	class="-mx-6 block px-6 py-4 transition-colors hover:bg-surface {selected ? 'bg-surface' : ''}"
	aria-label="Open {tin.name}"
>
	<div class="flex items-baseline justify-between gap-3">
		<div class="min-w-0 flex-1">
			<Display size="s" italic={false} as="h3">{tin.name}</Display>
			<div class="mt-0.5">
				<Mono size="meta" tone="muted">
					{tin.maker} · {REGION_LABELS[tin.region]}
				</Mono>
			</div>
		</div>
		<Mono size="meta" tone="muted">{remaining.toFixed(0)}/{tin.weightGrams}g</Mono>
	</div>

	<div class="mt-3">
		<ConsumptionRail percent={pct} />
	</div>

	{#if fresh.bowlsLeft != null}
		<div class="mt-2">
			<Mono size="meta" tone="faint">{bowlsLeftLabel(fresh.bowlsLeft)}</Mono>
		</div>
	{/if}
</a>
