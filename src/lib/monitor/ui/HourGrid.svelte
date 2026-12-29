<!-- One row per country, one cell per hour. Brighter means more headlines. -->
<script lang="ts">
	import { hourLabel } from '../derive';

	interface Props {
		rows: Array<{ key: string; name: string; hourly: number[] }>;
		now: number;
		onpick: (key: string) => void;
	}

	let { rows, now, onpick }: Props = $props();

	const max = $derived(Math.max(4, ...rows.flatMap((r) => r.hourly)));
	const step = (n: number) => (n === 0 ? 0 : Math.max(1, Math.ceil((n / max) * 4)));
	const legend = $derived.by(() => {
		const upTo = [1, 2, 3, 4].map((s) => Math.floor((s * max) / 4));
		return ['0', ...upTo.map((n, i) => (n > (upTo[i - 1] ?? 0) + 1 ? `up to ${n}` : `${n}`))];
	});
</script>

<div class="table-like">
	<div class="line ticks" aria-hidden="true">
		<span></span>
		<span class="hours">
			{#each [0, 6, 12, 18] as i (i)}<span>{hourLabel(i, now)}</span>{/each}
		</span>
	</div>
	{#each rows as row (row.key)}
		<div class="line">
			<button onclick={() => onpick(row.key)}>{row.name}</button>
			<span class="cells">
				{#each row.hourly as n, i (i)}
					<i class="s{step(n)}" title="{row.name}, {hourLabel(i, now)}: {n} headlines"></i>
				{/each}
			</span>
		</div>
	{/each}
</div>
<ul class="legend" aria-label="Headlines per hour">
	{#each legend as text, i (i)}<li><i class="s{i}"></i>{text}</li>{/each}
</ul>

<style>
	.line {
		display: grid;
		grid-template-columns: 116px minmax(0, 1fr);
		align-items: center;
		gap: 10px;
		padding: 2px 0;
	}

	button {
		overflow: hidden;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	button:hover {
		text-decoration: underline;
	}

	.hours {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		color: var(--ink-3);
		font-size: 12px;
	}

	.cells {
		display: grid;
		grid-template-columns: repeat(24, 1fr);
		gap: 2px;
	}

	.cells i {
		height: 22px;
		border-radius: var(--radius);
	}

	.s0 {
		background: var(--raise);
	}

	.s1 {
		background: var(--news-1);
	}

	.s2 {
		background: var(--news-2);
	}

	.s3 {
		background: var(--news-3);
	}

	.s4 {
		background: var(--news-4);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
		margin-top: 10px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.legend i {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 6px;
		border-radius: var(--radius);
		vertical-align: -1px;
	}
</style>
