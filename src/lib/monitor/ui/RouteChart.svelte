<!-- Ships a day through one route: a line of weekly averages against the same weeks a year before. -->
<script lang="ts">
	import type { Route } from '$lib/archive/types';

	let { route, height = 64 }: { route: Route; height?: number } = $props();

	const TOP = 4;
	let width = $state(280);
	let hover = $state<number | null>(null);

	/** Averages of 7 days, because weekends are quieter */
	const weekly = $derived(
		route.ships.slice(6).map((_, i) => {
			const week = route.ships.slice(i, i + 7);
			return week.reduce((a, b) => a + b, 0) / week.length;
		})
	);
	const max = $derived(Math.max(...weekly, route.yearAgo ?? 0, 1) * 1.08);
	const x = (i: number) => 1 + (i / Math.max(1, weekly.length - 1)) * (width - 6);
	const y = (v: number) => TOP + (1 - v / max) * (height - TOP - 1);
	const line = $derived(weekly.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '));
	const day = (i: number) =>
		new Date(
			Date.parse(route.until) - (weekly.length - 1 - i) * 24 * 60 * 60 * 1000
		).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

	function onpointermove(e: PointerEvent & { currentTarget: SVGSVGElement }) {
		const left = e.currentTarget.getBoundingClientRect().left;
		const at = Math.round(((e.clientX - left) / (width - 6)) * (weekly.length - 1));
		hover = Math.min(weekly.length - 1, Math.max(0, at));
	}
</script>

<div class="chart" bind:clientWidth={width}>
	<svg
		{width}
		{height}
		role="img"
		aria-label="Ships a day through the {route.name}, last three months"
		{onpointermove}
		onpointerleave={() => (hover = null)}
	>
		<line class="base" x1="0" x2={width} y1={height - 1} y2={height - 1} />
		{#if route.yearAgo !== null}
			<line class="year" x1="0" x2={width} y1={y(route.yearAgo)} y2={y(route.yearAgo)} />
		{/if}
		<polyline points={line} />
		{#if weekly.length > 0}
			{@const at = hover ?? weekly.length - 1}
			<circle cx={x(at)} cy={y(weekly[at])} r="3.5" />
		{/if}
	</svg>
	{#if hover !== null}
		<p style="left: {Math.min(Math.max(x(hover), 80), width - 80)}px">
			<b>{weekly[hover].toFixed(weekly[hover] < 10 ? 1 : 0)} a day</b> week to {day(hover)}
		</p>
	{/if}
</div>

<style>
	.chart {
		position: relative;
	}

	svg {
		display: block;
		touch-action: pan-y;
	}

	polyline {
		fill: none;
		stroke: var(--news-3);
		stroke-width: 2;
		stroke-linejoin: round;
	}

	.base {
		stroke: var(--line);
	}

	.year {
		stroke: var(--ink-3);
		stroke-dasharray: 3 4;
	}

	circle {
		fill: var(--ink);
		stroke: var(--bg);
		stroke-width: 2;
	}

	p {
		position: absolute;
		top: -22px;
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
