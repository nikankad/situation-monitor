<!-- Counts for each of the last 24 hours. With `onpick`, an hour can be chosen as a filter. -->
<script lang="ts">
	import { hourLabel, sum } from '../derive';

	interface Props {
		counts: number[];
		/** Part of each count to draw in the signal color */
		marked?: number[];
		now: number;
		height?: number;
		picked?: number | null;
		onpick?: (hour: number) => void;
		label: string;
	}

	let { counts, marked, now, height = 64, picked = null, onpick, label }: Props = $props();

	const max = $derived(Math.max(1, ...counts));
	const share = (n: number) => `${(n / max) * 100}%`;
	const text = (i: number) =>
		`${hourLabel(i, now)}: ${counts[i]} headlines${marked ? `, ${marked[i]} about conflict or unrest` : ''}`;
</script>

{#snippet bar(i: number)}
	<span class="stack" style="height: {height}px">
		<span class="rest" style="height: {share(counts[i] - (marked?.[i] ?? 0))}"></span>
		{#if marked}<span class="marked" style="height: {share(marked[i])}"></span>{/if}
	</span>
{/snippet}

<figure aria-label="{label}. {sum(counts)} in 24 hours.">
	<div class="hours">
		{#each [...counts.keys()] as i (i)}
			{#if onpick}
				<button
					class="hour"
					class:dim={picked !== null && picked !== i}
					aria-pressed={picked === i}
					aria-label={text(i)}
					title={text(i)}
					onclick={() => onpick(i)}>{@render bar(i)}</button
				>
			{:else}
				<span class="hour" title={text(i)}>{@render bar(i)}</span>
			{/if}
		{/each}
	</div>
	<div class="ticks" aria-hidden="true">
		{#each [0, 6, 12, 18] as i (i)}<span>{hourLabel(i, now)}</span>{/each}
		<span class="last">now</span>
	</div>
</figure>

<style>
	.hours {
		display: grid;
		grid-template-columns: repeat(24, 1fr);
		gap: 2px;
		border-bottom: 1px solid var(--line-2);
	}

	.hour {
		min-width: 0;
		border-radius: 3px 3px 0 0;
	}

	button.hour:hover {
		background: var(--raise);
	}

	.dim {
		opacity: 0.35;
	}

	.stack {
		display: flex;
		flex-direction: column;
		justify-content: end;
		gap: 1px;
	}

	.rest {
		border-radius: 2px 2px 0 0;
		background: var(--news-3);
	}

	.marked {
		border-radius: 1px 1px 0 0;
		background: var(--signal);
	}

	.ticks {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		position: relative;
		margin-top: 4px;
		color: var(--ink-3);
		font-size: 12px;
	}

	.last {
		position: absolute;
		right: 0;
	}
</style>
