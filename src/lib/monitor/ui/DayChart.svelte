<!-- A share of the world's recorded events, day by day, with the usual level and today marked. -->
<script lang="ts">
	interface Props {
		/** Oldest first, YYYY-MM-DD */
		days: string[];
		/** Events per 1,000 recorded worldwide, one for each day */
		values: number[];
		/** The last 24 hours, in the same unit */
		today?: number;
		label: string;
		height?: number;
	}

	let { days, values, today, label, height = 120 }: Props = $props();

	const PAD = { top: 14, right: 46, bottom: 20 };
	let width = $state(600);
	let hover = $state<number | null>(null);

	const all = $derived(today === undefined ? values : [...values, today]);
	const usual = $derived.by(() => {
		const recent = values.slice(-30).sort((a, b) => a - b);
		return recent[Math.floor(recent.length / 2)] ?? 0;
	});
	const max = $derived(Math.max(...all, 0.1) * 1.05);
	const x = (i: number) => (i / Math.max(1, all.length - 1)) * (width - PAD.right);
	const y = (v: number) => PAD.top + (1 - v / max) * (height - PAD.top - PAD.bottom);
	const line = $derived(all.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '));
	const last = $derived(all.length - 1);

	const nameDay = (day: string) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
	const months = $derived(
		days.flatMap((d, i) => (d.endsWith('-01') && i > 3 && i < days.length - 6 ? [{ d, i }] : []))
	);
	const share = (v: number) => `${(v / 10).toFixed(v < 10 ? 2 : 1)}%`;

	function onpointermove(e: PointerEvent & { currentTarget: SVGSVGElement }) {
		const left = e.currentTarget.getBoundingClientRect().left;
		const at = Math.round(((e.clientX - left) / (width - PAD.right)) * last);
		hover = Math.min(last, Math.max(0, at));
	}
</script>

<div class="chart" bind:clientWidth={width}>
	<svg
		{width}
		{height}
		role="img"
		aria-label="{label}. Usually {share(usual)}, now {share(all[last])}."
		{onpointermove}
		onpointerleave={() => (hover = null)}
	>
		<line class="base" x1="0" x2={width} y1={y(0)} y2={y(0)} />
		<polygon points="0,{y(0)} {line} {x(last)},{y(0)}" />
		<line class="usual" x1="0" x2={width - PAD.right} y1={y(usual)} y2={y(usual)} />
		<text x={width - PAD.right + 8} y={y(usual) + 4}>usual</text>
		<polyline points={line} />
		<circle cx={x(last)} cy={y(all[last])} r="4" class:hot={all[last] > usual * 1.4} />
		<text x="0" y={height - 4}>{nameDay(days[0])}</text>
		{#each months as m (m.d)}
			{#if x(m.i) > 60}<text x={x(m.i)} y={height - 4}>{nameDay(m.d)}</text>{/if}
		{/each}
		<text class="end" x={x(last)} y={height - 4}>today</text>
		{#if hover !== null}
			<line class="cross" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={y(0)} />
			<circle class="mark" cx={x(hover)} cy={y(all[hover])} r="3.5" />
		{/if}
	</svg>
	{#if hover !== null}
		<p class="tip" style="left: {Math.min(Math.max(x(hover), 70), width - 70)}px">
			<b>{share(all[hover])}</b>
			{days[hover] ? nameDay(days[hover]) : 'last 24 hours'}
		</p>
	{/if}
</div>

<style>
	.chart {
		position: relative;
	}

	svg {
		display: block;
		overflow: visible;
		touch-action: pan-y;
	}

	polygon {
		fill: color-mix(in srgb, var(--news-3) 14%, transparent);
	}

	polyline {
		fill: none;
		stroke: var(--news-3);
		stroke-width: 2;
		stroke-linejoin: round;
	}

	.base {
		stroke: var(--line-2);
	}

	.usual {
		stroke: var(--ink-3);
		stroke-dasharray: 3 4;
	}

	.cross {
		stroke: var(--line-2);
	}

	circle {
		fill: var(--ink);
		stroke: var(--bg);
		stroke-width: 2;
	}

	.hot {
		fill: var(--signal);
	}

	text {
		fill: var(--ink-3);
		font-size: 12px;
	}

	.end {
		text-anchor: middle;
	}

	.tip {
		position: absolute;
		top: -14px;
		padding: 2px 8px;
		border-radius: var(--radius);
		background: var(--raise);
		color: var(--ink-2);
		font-size: 12px;
		white-space: nowrap;
		transform: translateX(-50%);
		pointer-events: none;
	}

	b {
		color: var(--ink);
	}
</style>
