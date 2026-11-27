<script lang="ts">
	// Big-mono numeric flanked by hairline ± buttons.
	// Used for powder grams, water grams, water temp °C — the brewing parameters.

	let {
		value = $bindable(0),
		min = 0,
		max = Infinity,
		step = 1,
		digits = 0,
		unit = '',
		ariaLabel
	}: {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		digits?: number;
		unit?: string;
		ariaLabel?: string;
	} = $props();

	// Round through toFixed → Number to avoid floating drift on 0.1 step values.
	function clamp(n: number): number {
		return Math.max(min, Math.min(max, Number(n.toFixed(digits))));
	}
	function inc() {
		value = clamp(value + step);
	}
	function dec() {
		value = clamp(value - step);
	}

	// Hold to run. Powder moves in 0.1g steps, so usucha's 2.0 to koicha's 4.0 was
	// twenty separate taps. A tap still steps once, on click as before — so a
	// scroll that happens to start on a button changes nothing. Holding still for
	// a moment starts it running until the finger lifts or the value hits its
	// limit; the click that follows the release is then swallowed.
	const HOLD_DELAY = 380;
	const HOLD_EVERY = 70;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let ran = false;
	function stop() {
		clearTimeout(timer);
		timer = undefined;
	}
	function press(e: PointerEvent, fn: () => void) {
		if (e.button !== 0) return;
		stop();
		ran = false;
		const run = () => {
			ran = true;
			const before = value;
			fn();
			timer = value === before ? undefined : setTimeout(run, HOLD_EVERY);
		};
		timer = setTimeout(run, HOLD_DELAY);
	}
	function tap(fn: () => void) {
		stop();
		if (!ran) fn();
		ran = false;
	}
	$effect(() => stop);

	const formatted = $derived(value.toFixed(digits));
	const what = $derived(ariaLabel ? ` ${ariaLabel.toLowerCase()}` : '');
</script>

<div class="flex items-baseline gap-3" role="group" aria-label={ariaLabel}>
	<button
		type="button"
		onpointerdown={(e) => press(e, dec)}
		onpointerup={stop}
		onpointerleave={stop}
		onpointercancel={stop}
		onclick={() => tap(dec)}
		aria-disabled={value <= min}
		aria-label="Decrease{what}"
		class="grid h-9 w-9 touch-manipulation place-items-center rounded-full border border-rule font-mono text-[14px] leading-none text-muted select-none [-webkit-touch-callout:none] hover:text-ink aria-disabled:opacity-35"
		>−</button
	>

	<span
		class="min-w-[3ch] text-center font-mono text-[28px] font-light whitespace-nowrap text-ink tabular-nums"
		aria-live="polite">{formatted}</span
	>
	{#if unit}
		<span class="font-mono text-[11px] text-muted">{unit}</span>
	{/if}

	<button
		type="button"
		onpointerdown={(e) => press(e, inc)}
		onpointerup={stop}
		onpointerleave={stop}
		onpointercancel={stop}
		onclick={() => tap(inc)}
		aria-disabled={value >= max}
		aria-label="Increase{what}"
		class="grid h-9 w-9 touch-manipulation place-items-center rounded-full border border-rule font-mono text-[14px] leading-none text-muted select-none [-webkit-touch-callout:none] hover:text-ink aria-disabled:opacity-35"
		>+</button
	>
</div>
