<!--
	Design C: Topic board. A table of topics by hour.
	Answers "what is building up, and when did it start?" Each row is one tracked topic.
-->
<script lang="ts">
	import DayRange from './DayRange.svelte';
	import OddsList from './OddsList.svelte';
	import {
		ago,
		clock,
		contractTitle,
		count,
		dayPosition,
		formatChange,
		formatMillions,
		formatPrice,
		groupStories,
		historyEnd,
		hourLabel,
		sum,
		topicRows,
		type TopicRow
	} from '$lib/monitor/derive';
	import type { DesignProps } from '$lib/monitor/types';

	let {
		news,
		markets,
		predictions,
		contracts,
		now,
		history,
		sample = false
	}: DesignProps = $props();

	/** Heat steps for headline counts: 0, 1, 2, 3, 4, 5 or more. */
	const COUNT_STEPS = ['0', '1', '2', '3', '4', '5+'];
	/** Heat steps for article counts, where topics differ too much in size to share one scale:
	 *  each hour is compared with the topic's own average hour. */
	const RATIO_LIMITS = [0.5, 0.8, 1.1, 1.5, 2];
	const RATIO_STEPS = ['Under half', '', 'Average', '', '', 'Double or more'];

	const end = $derived(historyEnd(history, now));

	function heat(row: TopicRow, value: number): number {
		if (row.unit === 'headlines') return Math.min(value, COUNT_STEPS.length - 1);
		const ratio = value / (sum(row.hourly) / row.hourly.length);
		return RATIO_LIMITS.filter((limit) => ratio >= limit).length;
	}

	type SortKey = 'recent' | 'change' | 'sources';
	const SORTS: Array<{ id: SortKey; label: string }> = [
		{ id: 'recent', label: 'Busiest' },
		{ id: 'change', label: 'Rising' },
		{ id: 'sources', label: 'Most outlets' }
	];

	let sort = $state<SortKey>('recent');
	let chosenId = $state<string | null>(null);

	const topics = $derived(topicRows(news, now, history));
	const rows = $derived(
		[...topics].sort((a, b) => {
			if (sort === 'sources') return b.sources.length - a.sources.length;
			if (sort === 'change') return b.pace - a.pace;
			return b.recent - a.recent;
		})
	);
	const chosen = $derived(topics.find((t) => t.id === chosenId) ?? rows[0]);
	const stories = $derived(chosen ? groupStories(chosen.items, now) : []);

	const percent = (share: number) => `${Math.round(share * 100)}%`;
	const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
</script>

<div class="board">
	<header>
		<h1>Situation Monitor</h1>
		<div class="sorts" role="group" aria-label="Sort topics">
			{#each SORTS as s (s.id)}
				<button aria-pressed={sort === s.id} onclick={() => (sort = s.id)}>{s.label}</button>
			{/each}
		</div>
		<p class="stamp">{sample ? 'Sample data, ' : ''}{clock(now)}</p>
	</header>

	<ul class="tape" aria-label="Markets">
		{#each markets as item (item.symbol)}
			<li>
				<span class="name">{item.name}</span>
				<b>{formatPrice(item.price)}</b>
				<span class:up={item.changePercent > 0} class:down={item.changePercent < 0}>
					{formatChange(item.changePercent)}
				</span>
				<div class="range"><DayRange {item} /></div>
			</li>
		{/each}
	</ul>
	{#if markets.some((m) => dayPosition(m, m.price) !== null)}
		<p class="tape-key">Day range: dot is the price now, tick is the previous close.</p>
	{/if}

	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th scope="col" style="width: 15%">Topic</th>
					<th scope="col" style="width: 47%">
						<div class="axis">
							{#each [0, 6, 12, 18] as i (i)}<span>{hourLabel(i, end)}</span>{/each}
						</div>
					</th>
					<th scope="col" class="num" style="width: 7%"
						>{history ? `6h to ${clock(end)}` : 'Last 6h'}</th
					>
					<th scope="col" class="num" style="width: 7%">Change</th>
					<th scope="col" class="num" style="width: 7%">Outlets</th>
					<th scope="col" class="tone-cell" style="width: 17%">Headline tone</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.id)}
					<tr class:chosen={row.id === chosen?.id}>
						<th scope="row">
							<button aria-pressed={row.id === chosen?.id} onclick={() => (chosenId = row.id)}>
								{row.name}
							</button>
						</th>
						<td>
							<div
								class="heat"
								role="img"
								aria-label="{count(sum(row.hourly))} {row.unit} in 24 hours"
							>
								{#each row.hourly as value, i (i)}
									<span
										class="heat-{heat(row, value)}"
										title="{row.name}, {hourLabel(i, end)}: {count(value)} {row.unit}"
									></span>
								{/each}
							</div>
						</td>
						<td class="num strong">{count(row.recent)}</td>
						<td class="num"
							>{row.unit === 'articles'
								? formatChange((row.ratio - 1) * 100).replace(/\.\d/, '')
								: signed(row.recent - row.previous)}</td
						>
						<td class="num">{row.sources.length}</td>
						<td class="tone-cell">
							<div
								class="tone"
								role="img"
								aria-label="{percent(row.tone.negative)} negative, {percent(
									row.tone.neutral
								)} neutral, {percent(row.tone.positive)} positive"
								title="{percent(row.tone.negative)} negative, {percent(
									row.tone.neutral
								)} neutral, {percent(row.tone.positive)} positive"
							>
								{#if row.tone.negative > 0}
									<span class="negative" style="flex-grow: {row.tone.negative}"></span>
								{/if}
								{#if row.tone.neutral > 0}
									<span class="neutral" style="flex-grow: {row.tone.neutral}"></span>
								{/if}
								{#if row.tone.positive > 0}
									<span class="positive" style="flex-grow: {row.tone.positive}"></span>
								{/if}
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<div class="legend">
		<span
			>{history ? 'Articles per hour, against the topic’s own average' : 'Headlines per hour'}</span
		>
		{#each history ? RATIO_STEPS : COUNT_STEPS as label, i (i)}
			<span><i class="heat-{i}"></i>{label}</span>
		{/each}
		<span class="tone-key"><i class="negative"></i>Negative</span>
		<span><i class="neutral"></i>Neutral</span>
		<span><i class="positive"></i>Positive</span>
	</div>

	<div class="detail">
		<section>
			{#if chosen}
				<h2>{chosen.name}</h2>
				<ol>
					{#each stories.slice(0, 6) as story (story.id)}
						<li>
							<a href={story.items[0].link}>{story.title}</a>
							<p>
								{story.sources.length}
								{story.sources.length === 1 ? 'outlet' : 'outlets'}, first seen
								{clock(story.firstSeen)}, latest {ago(story.lastSeen)}
							</p>
						</li>
					{/each}
				</ol>
			{:else}
				<h2>No tracked topics yet</h2>
				<p>Topics appear here once headlines match them.</p>
			{/if}
		</section>
		{#if predictions.length > 0}
			<section>
				<h2>Prediction markets</h2>
				<OddsList predictions={predictions.slice(0, 4)} />
			</section>
		{/if}
		{#if contracts.length > 0}
			<section>
				<h2>Largest new contracts</h2>
				<ol>
					{#each contracts.slice(0, 4) as contract (contract.id)}
						<li>
							<a href={contract.url}>{contractTitle(contract.description)}</a>
							<p>{formatMillions(contract.amount)}, {contract.subAgency}, {contract.vendor}</p>
						</li>
					{/each}
				</ol>
			</section>
		{/if}
	</div>
</div>

<style>
	.board {
		color-scheme: dark;
		--surface: #1b1a18;
		--ink: #f2efe9;
		--ink-2: #b0aaa0;
		--rule: #35322e;
		--track: #3b3833;
		--bar: #d98f1f;
		--up: #8fc79a;
		--down: #f0917f;
		--negative: #de6a4c;
		--neutral: #57534c;
		--positive: #5a9fe0;

		min-height: 100vh;
		box-sizing: border-box;
		padding: 0 clamp(16px, 2.5vw, 36px) 48px;
		background: var(--surface);
		color: var(--ink);
		font:
			400 15px/1.4 Archivo,
			'Helvetica Neue',
			Arial,
			sans-serif;
	}

	h1,
	h2,
	p,
	ul,
	ol {
		margin: 0;
		padding: 0;
	}

	ul,
	ol {
		list-style: none;
	}

	button {
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	:is(button, a):focus-visible {
		outline: 2px solid var(--bar);
		outline-offset: 2px;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 28px;
		padding: 10px 0;
	}

	h1 {
		font-size: 18px;
		font-weight: 700;
	}

	.sorts {
		display: flex;
		flex: 1;
	}

	.sorts button {
		min-height: 44px;
		padding: 0 14px;
		color: var(--ink-2);
	}

	.sorts button[aria-pressed='true'] {
		color: var(--ink);
		font-weight: 650;
		box-shadow: inset 0 -2px var(--bar);
	}

	.stamp {
		color: var(--ink-2);
		font-size: 14px;
	}

	.tape {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 16px 24px;
		padding: 16px 0 10px;
		border-top: 1px solid var(--rule);
	}

	.tape-key {
		padding-bottom: 14px;
		border-bottom: 1px solid var(--rule);
		color: var(--ink-2);
		font-size: 13px;
	}

	.tape .name {
		display: block;
		color: var(--ink-2);
		font-size: 13px;
	}

	.tape b {
		margin-right: 6px;
		font-size: 19px;
		font-weight: 600;
	}

	.tape .range {
		margin-top: 4px;
	}

	.up {
		color: var(--up);
	}

	.down {
		color: var(--down);
	}

	.scroll {
		overflow-x: auto;
		padding-top: 20px;
	}

	table {
		width: 100%;
		min-width: 960px;
		border-collapse: separate;
		border-spacing: 0;
		table-layout: fixed;
	}

	th,
	td {
		padding: 0;
		text-align: left;
		font-weight: 400;
	}

	thead th {
		padding-bottom: 8px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.strong {
		font-size: 17px;
		font-weight: 650;
	}

	.tone-cell {
		padding-left: 32px;
	}

	.axis {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
	}

	/* Topic names stay in view when the table scrolls sideways */
	th:first-child {
		position: sticky;
		left: 0;
		padding-right: 12px;
		background: var(--surface);
	}

	tbody button {
		width: 100%;
		min-height: 40px;
		padding: 0;
		text-align: left;
		font-size: 16px;
		font-weight: 500;
	}

	tbody button:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
	}

	tbody :is(th, td) {
		border-top: 1px solid transparent;
		border-bottom: 1px solid transparent;
	}

	.chosen :is(th, td) {
		border-color: var(--ink-2);
	}

	.chosen button {
		font-weight: 700;
	}

	.heat {
		display: grid;
		grid-template-columns: repeat(24, 1fr);
		gap: 2px;
	}

	.heat span {
		height: 30px;
		border-radius: 2px;
	}

	.heat-0 {
		background: #282623;
	}
	.heat-1 {
		background: #573b13;
	}
	.heat-2 {
		background: #875a14;
	}
	.heat-3 {
		background: #b97a18;
	}
	.heat-4 {
		background: #e6a035;
	}
	.heat-5 {
		background: #ffd58a;
	}

	.tone {
		display: flex;
		gap: 2px;
		height: 8px;
	}

	.tone span {
		border-radius: 2px;
	}

	.negative {
		background: var(--negative);
	}

	.neutral {
		background: var(--neutral);
	}

	.positive {
		background: var(--positive);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 16px;
		padding: 16px 0 32px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.legend i {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 6px;
		border-radius: 2px;
		vertical-align: -1px;
	}

	.tone-key {
		margin-left: auto;
	}

	.detail {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
		gap: 32px 48px;
		padding-top: 24px;
		border-top: 1px solid var(--rule);
	}

	h2 {
		margin-bottom: 14px;
		font-size: 18px;
		font-weight: 650;
	}

	ol {
		display: grid;
		gap: 14px;
	}

	.detail p {
		margin-top: 2px;
		color: var(--ink-2);
		font-size: 14px;
	}

	@media (max-width: 700px) {
		.tone-key {
			margin-left: 0;
		}
	}
</style>
