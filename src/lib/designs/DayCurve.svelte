<!--
	Design D: Day curve. The last 24 hours as a set of waves, in the order they peaked.
	Answers "how did the day unfold?" Drag the time slider to read any hour.
-->
<script lang="ts">
	import { area, curveMonotoneX, line } from 'd3';
	import {
		groupStories,
		hourLabel,
		HOURS,
		inSentence,
		sum,
		topicRows,
		type TopicRow
	} from './derive';
	import type { DesignProps } from './types';

	let { news, markets, now, sample = false }: DesignProps = $props();

	const RIDGE = 78;
	const HOUR = 60 * 60 * 1000;

	let hour = $state<number | null>(null);
	let width = $state(720);

	/** Average each hour with its neighbours so single headlines don't read as spikes. */
	function smooth(values: number[]): number[] {
		return values.map((_, i) => {
			const near = values.slice(Math.max(0, i - 1), i + 2);
			return near.reduce((a, b) => a + b, 0) / near.length;
		});
	}

	function leadIn(topic: TopicRow, bin: number): string | null {
		const items = topic.items.filter(
			(i) => HOURS - 1 - Math.floor((now - i.timestamp) / HOUR) === bin
		);
		return groupStories(items, now)[0]?.title ?? null;
	}

	const waves = $derived(
		topicRows(news, now)
			.map((topic) => {
				const values = smooth(topic.hourly);
				const peak = values.lastIndexOf(Math.max(...values));
				return { topic, values, peak };
			})
			.sort((a, b) => a.peak - b.peak || a.values[a.peak] - b.values[b.peak])
	);
	const top = $derived(Math.max(1, ...waves.flatMap((w) => w.values)));

	const x = (i: number) => ((i + 0.5) / HOURS) * width;
	const y = (v: number) => RIDGE - (v / top) * (RIDGE - 4);

	const outline = $derived(
		line<number>()
			.x((_, i) => x(i))
			.y((v) => y(v))
			.curve(curveMonotoneX)
	);
	const fill = $derived(
		area<number>()
			.x((_, i) => x(i))
			.y0(RIDGE)
			.y1((v) => y(v))
			.curve(curveMonotoneX)
	);

	/** The topic with the most headlines between two hourly bins. */
	function leader(from: number, to: number) {
		const total = (t: TopicRow) => sum(t.hourly.slice(from, to));
		return [...waves].sort((a, b) => total(b.topic) - total(a.topic))[0];
	}

	const early = $derived(leader(0, HOURS / 2));
	const latest = $derived(leader(HOURS - 4, HOURS));
	const biggest = $derived(
		[...markets].sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))[0]
	);
</script>

<div class="day">
	<header>
		<p class="brand">Situation Monitor</p>
		<p class="stamp">{sample ? 'Sample data, ' : ''}last 24 hours</p>
	</header>

	{#if early && latest}
		<h1>
			{#if early === latest}
				{latest.topic.name} has led for most of the day.
			{:else}
				{early.topic.name} peaked at {hourLabel(early.peak, now)}. Now it’s {inSentence(
					latest.topic.name
				)}.
			{/if}
		</h1>
		{#if biggest}
			<p class="sub">
				Topics are listed in the order they peaked. The biggest market move was {biggest.name},
				{biggest.changePercent > 0 ? 'up' : 'down'}
				{Math.abs(biggest.changePercent).toFixed(1)}%.
			</p>
		{/if}
	{/if}

	<div class="grid head">
		<span>Topic</span>
		<span class="axis">
			{#each [0, 6, 12, 18] as i (i)}<span>{hourLabel(i, now)}</span>{/each}
		</span>
		<span
			>{hour === null
				? 'Leading headline at the peak'
				: `Leading headline at ${hourLabel(hour, now)}`}</span
		>
	</div>

	<ol>
		{#each waves as { topic, values, peak }, index (topic.id)}
			{@const at = hour ?? peak}
			<li class="grid">
				<h2>{topic.name}</h2>
				<div class="wave">
					{#if index === 0}<div class="measure" bind:clientWidth={width}></div>{/if}
					<svg
						{width}
						height={RIDGE}
						role="img"
						aria-label="{topic.name}: peaked around {hourLabel(peak, now)}"
					>
						<path class="fill" d={fill(values)} />
						<path class="line" d={outline(values)} />
						<circle cx={x(at)} cy={y(values[at])} r="5" />
					</svg>
				</div>
				<p>
					{#if hour === null}<b>{hourLabel(peak, now)}</b>{/if}
					{leadIn(topic, at) ?? (hour === null ? topic.items[0].title : 'Nothing this hour')}
				</p>
			</li>
		{/each}
	</ol>

	<div class="grid scrub">
		<label for="day-hour">Read one hour</label>
		<input
			id="day-hour"
			type="range"
			min="0"
			max={HOURS - 1}
			value={hour ?? HOURS - 1}
			aria-valuetext={hourLabel(hour ?? HOURS - 1, now)}
			oninput={(e) => (hour = Number(e.currentTarget.value))}
		/>
		<button disabled={hour === null} onclick={() => (hour = null)}>Back to peaks</button>
	</div>
	<p class="note">
		Height is headlines per hour, averaged over 3 hours, on one scale for all topics.
	</p>
</div>

<style>
	.day {
		--surface: #eaf1ec;
		--ink: #10261b;
		--ink-2: #4a6155;
		--rule: #c6d5cb;
		--wave: #1f6f4a;

		min-height: 100vh;
		box-sizing: border-box;
		padding: 0 clamp(16px, 4.5vw, 64px) 40px;
		background: var(--surface);
		color: var(--ink);
		font:
			400 16px/1.4 'Schibsted Grotesk',
			'Segoe UI',
			system-ui,
			sans-serif;
	}

	h1,
	h2,
	p,
	ol {
		margin: 0;
		padding: 0;
	}

	ol {
		list-style: none;
	}

	header {
		display: flex;
		justify-content: space-between;
		padding: 20px 0;
	}

	.brand {
		font-weight: 700;
	}

	.stamp,
	.note,
	.head {
		color: var(--ink-2);
		font-size: 14px;
	}

	h1 {
		max-width: 22em;
		padding: 20px 0 14px;
		font-size: clamp(28px, 3vw, 42px);
		font-weight: 600;
		line-height: 1.12;
		letter-spacing: -0.025em;
		text-wrap: balance;
	}

	.sub {
		max-width: 44em;
		padding-bottom: 36px;
		color: var(--ink-2);
		font-size: 17px;
	}

	.grid {
		display: grid;
		grid-template-columns: 160px minmax(0, 1fr) 340px;
		gap: 0 32px;
	}

	.head {
		position: relative;
		z-index: 1;
		padding-bottom: 32px;
	}

	.axis {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
	}

	li {
		align-items: end;
		height: 58px;
	}

	h2 {
		font-size: 17px;
		font-weight: 600;
		line-height: 1.2;
	}

	li p {
		display: -webkit-box;
		overflow: hidden;
		font-size: 15px;
		line-height: 1.3;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	li b {
		margin-right: 6px;
		font-weight: 600;
	}

	.wave {
		position: relative;
		height: 58px;
		border-bottom: 1px solid var(--rule);
	}

	.measure {
		width: 100%;
	}

	/* Taller than its row, so busy topics rise over the one above */
	svg {
		position: absolute;
		bottom: 0;
		left: 0;
		overflow: visible;
	}

	.fill {
		fill: var(--wave);
		fill-opacity: 0.22;
	}

	.line {
		fill: none;
		stroke: var(--wave);
		stroke-width: 2px;
	}

	circle {
		fill: var(--ink);
		stroke: var(--surface);
		stroke-width: 2px;
	}

	.scrub {
		align-items: center;
		padding: 18px 0 10px;
	}

	input {
		width: 100%;
		min-height: 44px;
		accent-color: var(--wave);
	}

	button {
		justify-self: start;
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 4px;
		cursor: pointer;
	}

	button:disabled {
		visibility: hidden;
	}

	:is(input, button):focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}

	@media (max-width: 900px) {
		.grid {
			grid-template-columns: minmax(0, 1fr);
		}

		.head > :not(.axis) {
			display: none;
		}

		li {
			height: auto;
			padding-bottom: 18px;
		}

		li .wave {
			order: -1;
			margin-bottom: 8px;
		}
	}
</style>
