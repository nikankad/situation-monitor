<!--
	Design G: Coverage. Stories against outlets.
	Answers "who is reporting this, and who had it first?" One lonely dot is a reason to wait.
-->
<script lang="ts">
	import { ago, clock, groupStories, lastDay, type Story } from '$lib/monitor/derive';
	import type { DesignProps } from '$lib/monitor/types';

	let { news, now, sample = false }: DesignProps = $props();

	const today = $derived(lastDay(news, now));

	const HOUR = 60 * 60 * 1000;
	const MAX_OUTLETS = 12;
	const FEW = 4;

	type Filter = 'all' | 'few' | 'many';
	const FILTERS: Array<{ id: Filter; label: string }> = [
		{ id: 'all', label: 'All stories' },
		{ id: 'few', label: `${FEW} outlets or fewer` },
		{ id: 'many', label: `More than ${FEW}` }
	];

	let filter = $state<Filter>('all');
	let chosenId = $state<string | null>(null);

	/** When each outlet first carried the story, earliest first. */
	function arrivals(story: Story): Array<{ source: string; time: number }> {
		const first = new Map<string, number>();
		for (const item of story.items) {
			const seen = first.get(item.source);
			if (seen === undefined || item.timestamp < seen) first.set(item.source, item.timestamp);
		}
		return [...first.entries()]
			.map(([source, time]) => ({ source, time }))
			.sort((a, b) => a.time - b.time);
	}

	const rows = $derived(
		groupStories(today, now).map((story) => {
			const order = arrivals(story);
			return { story, order, bySource: new Map(order.map((a) => [a.source, a.time])) };
		})
	);

	const outlets = $derived.by(() => {
		const totals = new Map<string, { carried: number; shared: number; first: number }>();
		for (const { order } of rows) {
			order.forEach(({ source }, i) => {
				const t = totals.get(source) ?? { carried: 0, shared: 0, first: 0 };
				t.carried++;
				// Only shared stories say anything about who was first
				if (order.length > 1) {
					t.shared++;
					if (order[i].time === order[0].time) t.first++;
				}
				totals.set(source, t);
			});
		}
		return [...totals.entries()]
			.map(([name, t]) => ({ name, ...t }))
			.sort((a, b) => b.shared - a.shared || b.carried - a.carried)
			.slice(0, MAX_OUTLETS);
	});

	const shown = $derived(
		rows
			.filter(({ order }) =>
				filter === 'all' ? true : filter === 'few' ? order.length <= FEW : order.length > FEW
			)
			.slice(0, 14)
	);
	const chosen = $derived(shown.find((r) => r.story.id === chosenId) ?? shown[0]);

	/** Times can tie, because GDELT finds articles in batches. */
	function firstText(order: Array<{ source: string; time: number }>): string {
		const tied = order.filter((o) => o.time === order[0].time);
		return tied.length === 1
			? `${tied[0].source} had it first.`
			: `${tied.length} outlets share the earliest time.`;
	}

	/** How long after the first outlet, in three steps. */
	function lag(row: (typeof rows)[number], time: number): 'first' | 'soon' | 'later' {
		const wait = time - row.order[0].time;
		if (wait === 0) return 'first';
		return wait <= 6 * HOUR ? 'soon' : 'later';
	}
</script>

<div class="coverage">
	<header>
		<h1>Situation Monitor</h1>
		<div class="filters" role="group" aria-label="Filter stories">
			{#each FILTERS as f (f.id)}
				<button aria-pressed={filter === f.id} onclick={() => (filter = f.id)}>{f.label}</button>
			{/each}
		</div>
		<p class="stamp">{sample ? 'Sample data, ' : ''}{clock(now)}</p>
	</header>

	<p class="key">
		<span><i class="dot first"></i>First to carry it</span>
		<span><i class="dot soon"></i>Within 6 hours of the first</span>
		<span><i class="dot later"></i>Later</span>
	</p>

	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th scope="col" style="width: 31%">Story</th>
					<th scope="col" class="total" style="width: 6%">Outlets</th>
					{#each outlets as outlet (outlet.name)}
						<th scope="col" class="cell" style="width: {63 / outlets.length}%">{outlet.name}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each shown as row (row.story.id)}
					<tr class:chosen={row.story.id === chosen?.story.id}>
						<th scope="row">
							<button
								aria-pressed={row.story.id === chosen?.story.id}
								onclick={() => (chosenId = row.story.id)}>{row.story.title}</button
							>
						</th>
						<td class="total">{row.order.length}</td>
						{#each outlets as outlet (outlet.name)}
							{@const time = row.bySource.get(outlet.name)}
							<td class="cell">
								{#if time !== undefined}
									<i
										class="dot {lag(row, time)}"
										role="img"
										aria-label="{lag(row, time)}, {clock(time)}"
										title="{outlet.name}, {clock(time)}"
									></i>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr>
					<th scope="row">Shared stories each outlet had first</th>
					<td class="total"></td>
					{#each outlets as outlet (outlet.name)}<td class="cell">{outlet.first}</td>{/each}
				</tr>
			</tfoot>
		</table>
	</div>

	{#if chosen}
		<section>
			<h2>{chosen.story.title}</h2>
			<p>
				{chosen.order.length === 1
					? 'Only one of the outlets we follow has this.'
					: `${firstText(chosen.order)} Latest mention ${ago(chosen.story.lastSeen)}.`}
			</p>
			<ol>
				{#each chosen.order as { source, time } (source)}
					<li>
						<i class="dot {lag(chosen, time)}"></i>
						<b>{clock(time)}</b>
						<span>{source}</span>
					</li>
				{/each}
			</ol>
		</section>
	{:else}
		<p class="empty">No stories match this filter.</p>
	{/if}
</div>

<style>
	.coverage {
		--surface: #ffffff;
		--ink: #1d2433;
		--ink-2: #5a6479;
		--rule: #e1e5ec;
		--first: #c2185b;
		--soon: #1d2433;
		--later: #a3adbf;

		min-height: 100vh;
		box-sizing: border-box;
		padding: 0 clamp(16px, 3vw, 44px) 48px;
		background: var(--surface);
		color: var(--ink);
		font:
			400 15px/1.4 'Hanken Grotesk',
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

	button {
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	button:focus-visible {
		outline: 2px solid var(--first);
		outline-offset: 2px;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 28px;
		padding: 14px 0;
	}

	h1 {
		font-size: 18px;
		font-weight: 700;
	}

	.filters {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
	}

	.filters button {
		min-height: 44px;
		padding: 0 14px;
		border-radius: 22px;
		color: var(--ink-2);
	}

	.filters button[aria-pressed='true'] {
		background: var(--ink);
		color: var(--surface);
	}

	.stamp,
	.key {
		color: var(--ink-2);
		font-size: 14px;
	}

	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 24px;
		padding: 12px 0 20px;
	}

	.key .dot {
		margin-right: 8px;
	}

	.dot {
		display: inline-block;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		vertical-align: -1px;
	}

	/* The first outlet differs in size as well as color */
	.dot.first {
		width: 20px;
		height: 20px;
		background: var(--first);
		vertical-align: -5px;
	}

	.dot.soon {
		background: var(--soon);
	}

	.dot.later {
		background: var(--later);
	}

	.scroll {
		overflow-x: auto;
	}

	table {
		width: 100%;
		min-width: 1100px;
		border-collapse: separate;
		border-spacing: 0;
		table-layout: fixed;
	}

	th,
	td {
		height: 42px;
		padding: 0;
		border-bottom: 1px solid var(--rule);
		text-align: left;
		font-weight: 400;
	}

	thead th {
		padding-bottom: 10px;
		color: var(--ink-2);
		font-size: 13px;
		line-height: 1.2;
		vertical-align: bottom;
	}

	thead .cell {
		padding-inline: 3px;
		overflow-wrap: anywhere;
	}

	.cell {
		text-align: center;
		line-height: 1;
	}

	.total {
		padding-right: 16px;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	tbody .total {
		font-size: 18px;
		font-weight: 650;
	}

	tbody button {
		width: 100%;
		min-height: 42px;
		padding: 4px 0;
		text-align: left;
		line-height: 1.25;
	}

	tbody button:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.chosen :is(th, td) {
		background: #f1f3f7;
	}

	.chosen button {
		font-weight: 650;
	}

	tfoot :is(th, td) {
		border: 0;
		color: var(--ink-2);
		font-size: 14px;
	}

	section {
		padding-top: 36px;
	}

	h2 {
		font-size: 26px;
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.02em;
	}

	section p {
		padding: 6px 0 24px;
		color: var(--ink-2);
		font-size: 16px;
	}

	section ol {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 18px 12px;
	}

	section li {
		display: grid;
		grid-template-columns: 28px 1fr;
		align-items: center;
	}

	section li span {
		grid-column: 2;
		color: var(--ink-2);
		font-size: 14px;
	}

	.empty {
		padding: 40px 0;
	}

	@media (max-width: 700px) {
		.filters {
			order: 1;
			flex: 1 0 100%;
			margin-left: -14px;
		}

		.filters button {
			padding: 0 12px;
			font-size: 14px;
		}

		.stamp {
			margin-left: auto;
		}

		/* The story column stays put while outlets scroll past it */
		table {
			min-width: 1180px;
		}

		th:first-child {
			position: sticky;
			z-index: 1;
			left: 0;
			padding-right: 10px;
			background: var(--surface);
		}

		.chosen th:first-child {
			background: #f1f3f7;
		}

		thead th:first-child {
			width: 16% !important;
		}

		tbody button {
			font-size: 14px;
		}
	}
</style>
