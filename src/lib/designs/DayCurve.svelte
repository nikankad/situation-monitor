<!--
	Design D: Day curve. The last 24 hours as a set of waves, in the order they peaked.
	Answers "how did the day unfold?" Drag the time slider to read any hour.
-->
<script lang="ts">
	import { area, curveMonotoneX, line } from 'd3';
	import {
		clock,
		count,
		groupStories,
		historyEnd,
		hourBin,
		hourLabel,
		HOURS,
		inSentence,
		movers,
		sum,
		topicRows,
		type TopicRow
	} from '$lib/monitor/derive';
	import type { DesignProps } from '$lib/monitor/types';

	let { news, markets, now, history, sample = false }: DesignProps = $props();

	const RIDGE = 78;
	const MAX_WAVES = 12;
	/** A topic needs this many headlines before the title says it peaked. */
	const MIN_PEAK = 4;

	const end = $derived(historyEnd(history, now));

	let hour = $state<number | null>(null);
	let width = $state(720);

	/** Average each hour with its neighbours so single headlines don't read as spikes. */
	function smooth(values: number[]): number[] {
		return values.map((_, i) => {
			const near = values.slice(Math.max(0, i - 1), i + 2);
			return near.reduce((a, b) => a + b, 0) / near.length;
		});
	}

	/** The main headline within an hour of the chosen one, as the waves are averaged that way too. */
	function leadIn(topic: TopicRow, bin: number): string | null {
		const items = topic.items.filter((i) => {
			const at = hourBin(i.timestamp, end);
			return at !== null && Math.abs(at - bin) <= 1;
		});
		return groupStories(items, end)[0]?.title ?? null;
	}

	const waves = $derived(
		// With full counts every topic has a wave; keep the ones in the headlines
		topicRows(news, now, history)
			.sort((a, b) => b.items.length - a.items.length)
			.slice(0, MAX_WAVES)
			.map((topic) => {
				const values = smooth(topic.hourly);
				const peak = values.lastIndexOf(Math.max(...values));
				return { topic, values, peak };
			})
			.sort((a, b) => a.peak - b.peak || a.values[a.peak] - b.values[b.peak])
	);
	const top = $derived(Math.max(1, ...waves.flatMap((w) => w.values)));

	const x = (i: number) => ((i + 0.5) / HOURS) * width;
	const y = (v: number, scale: number) => RIDGE - (v / scale) * (RIDGE - 4);
	/** Article counts differ too much between topics to share a scale, so each wave fills its row. */
	const scaleFor = (values: number[]) => (history ? Math.max(1, ...values) : top);

	const outline = (values: number[]) =>
		line<number>()
			.x((_, i) => x(i))
			.y((v) => y(v, scaleFor(values)))
			.curve(curveMonotoneX)(values);
	const fill = (values: number[]) =>
		area<number>()
			.x((_, i) => x(i))
			.y0(RIDGE)
			.y1((v) => y(v, scaleFor(values)))
			.curve(curveMonotoneX)(values);

	/** The topic that stood out most between two hourly bins. */
	function leader(from: number, to: number) {
		// Compare each topic with its own day, so a topic that is always large doesn't always lead
		const total = (t: TopicRow) => sum(t.hourly.slice(from, to)) / (history ? sum(t.hourly) : 1);
		return [...waves].sort((a, b) => total(b.topic) - total(a.topic))[0];
	}

	const early = $derived(leader(0, HOURS / 2));
	const latest = $derived(leader(HOURS - 4, HOURS));
	const biggest = $derived(movers(markets)[0]);
</script>

<div class="day">
	<header>
		<p class="brand">Situation Monitor</p>
		<p class="stamp">
			{sample ? 'Sample data, ' : ''}{history ? `24 hours to ${clock(end)}` : 'last 24 hours'}
		</p>
	</header>

	{#if early && latest}
		<h1>
			{#if sum(early.topic.hourly) < MIN_PEAK}
				{latest.topic.name} leads a quiet day.
			{:else if early === latest}
				{latest.topic.name} has led for most of the day.
			{:else}
				{early.topic.name} peaked at {hourLabel(early.peak, end)}. Now it’s {inSentence(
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
			{#each [0, 6, 12, 18] as i (i)}<span>{hourLabel(i, end)}</span>{/each}
		</span>
		<span
			>{hour === null
				? 'Leading headline at the peak'
				: `Leading headline at ${hourLabel(hour, end)}`}</span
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
						aria-label="{topic.name}: peaked around {hourLabel(peak, end)}"
					>
						<path class="fill" d={fill(values)} />
						<path class="line" d={outline(values)} />
						<circle cx={x(at)} cy={y(values[at], scaleFor(values))} r="5" />
					</svg>
				</div>
				<p>
					{#if hour === null}<b>{hourLabel(peak, end)}</b>{/if}
					{leadIn(topic, at) ??
						(history ? `${count(topic.hourly[at])} articles` : 'Nothing this hour')}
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
			aria-valuetext={hourLabel(hour ?? HOURS - 1, end)}
			oninput={(e) => (hour = Number(e.currentTarget.value))}
		/>
		<button disabled={hour === null} onclick={() => (hour = null)}>Back to peaks</button>
	</div>
	{#if waves.length === 0}<p class="note">No tracked topics in the last 24 hours.</p>{/if}
	<p class="note">
		{history
			? 'Height is articles per hour, averaged over 3 hours. Each topic has its own scale.'
			: 'Height is headlines per hour, averaged over 3 hours, on one scale for all topics.'}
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
