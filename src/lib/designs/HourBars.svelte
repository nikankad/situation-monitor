<script lang="ts">
	import { hourLabel, sum } from '$lib/monitor/derive';

	interface Props {
		/** Counts per hour, oldest first. */
		values: number[];
		now: number;
		height?: number;
		/** Top of the scale. Share one value across rows that should be compared. */
		max?: number;
		/** How many of the latest hours to emphasize. */
		recent?: number;
	}

	let { values, now, height = 24, max, recent = 6 }: Props = $props();

	const top = $derived(Math.max(1, max ?? Math.max(...values)));
</script>

<div
	class="bars"
	style="height: {height}px"
	role="img"
	aria-label="{sum(values)} headlines over the last {values.length} hours"
>
	{#each values as value, i (i)}
		<div class="slot" title="{hourLabel(i, now)}: {value} headlines">
			<div
				class="bar"
				class:recent={i >= values.length - recent}
				style="height: {(value / top) * 100}%"
			></div>
		</div>
	{/each}
</div>

<style>
	.bars {
		display: flex;
		gap: 2px;
		border-bottom: 1px solid var(--rule);
	}

	.slot {
		display: flex;
		flex: 1;
		align-items: flex-end;
		justify-content: center;
		min-width: 0;
	}

	.bar {
		width: 100%;
		max-width: 24px;
		border-radius: 2px 2px 0 0;
		background: var(--bar-quiet);
	}

	.bar.recent {
		background: var(--bar);
	}
</style>
