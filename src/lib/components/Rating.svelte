<script lang="ts">
	// Half-point rating dots. Each dot has two clickable halves:
	//   - Left half  → sets value to (i + 0.5)
	//   - Right half → sets value to (i + 1)
	// Tapping the same value again clears the rating (un-rate).
	//
	// Display-only mode (no `interactive` prop) draws the same dots with no
	// buttons over them.

	let {
		value = $bindable(0),
		max = 5,
		size = 8,
		interactive = false,
		ariaLabel
	}: {
		value?: number;
		max?: number;
		size?: number;
		interactive?: boolean;
		ariaLabel?: string;
	} = $props();

	function set(n: number) {
		if (!interactive) return;
		value = value === n ? 0 : n;
	}

	function leftFilled(i: number) {
		return value >= i + 0.5;
	}
	function rightFilled(i: number) {
		return value >= i + 1;
	}

	// Interactive geometry: the space between dots, and the height of a tap.
	const GAP = 12;
	const HIT = 44;
</script>

<!-- Interactive: the dot is drawn once, and two transparent buttons lie over
     it — one per half, each 44pt tall and reaching halfway into the gap beside
     it. The halves used to BE the buttons: 5×10px at the size the forms drew
     them, which a fingertip cannot choose between. The hit boxes are absolutely
     positioned so they add nothing to the row's height. -->
<div
	class="flex items-center {interactive ? '' : 'gap-1.5'}"
	style={interactive ? `gap: ${GAP}px;` : undefined}
	role={interactive ? 'group' : 'img'}
	aria-label={ariaLabel ?? `Rating ${value} of ${max}`}
>
	{#each Array.from({ length: max }), i (i)}
		<div class="relative shrink-0" style="width: {size}px; height: {size}px;">
			<div
				class="flex h-full w-full overflow-hidden rounded-full border-[0.5px] border-rule"
				aria-hidden="true"
			>
				<span class="h-full w-1/2 transition-colors {leftFilled(i) ? 'bg-data' : ''}"></span>
				<span class="h-full w-1/2 transition-colors {rightFilled(i) ? 'bg-data' : ''}"></span>
			</div>
			{#if interactive}
				<button
					type="button"
					aria-label="{i + 0.5} of {max}"
					aria-pressed={value === i + 0.5}
					onclick={() => set(i + 0.5)}
					class="absolute rounded-l-full"
					style="left: -{GAP / 2}px; width: {size / 2 + GAP / 2}px; top: {(size - HIT) /
						2}px; height: {HIT}px;"
				></button>
				<button
					type="button"
					aria-label="{i + 1} of {max}"
					aria-pressed={value === i + 1}
					onclick={() => set(i + 1)}
					class="absolute rounded-r-full"
					style="right: -{GAP / 2}px; width: {size / 2 + GAP / 2}px; top: {(size - HIT) /
						2}px; height: {HIT}px;"
				></button>
			{/if}
		</div>
	{/each}
</div>
