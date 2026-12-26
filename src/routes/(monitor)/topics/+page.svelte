<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { count, historyEnd, hourLabel, topicRows, type TopicRow } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import HourChart from '$lib/monitor/ui/HourChart.svelte';
	import StoryItem from '$lib/monitor/ui/StoryItem.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const history = $derived(live.history);
	const end = $derived(historyEnd(history, live.now));
	const rows = $derived(topicRows(world.news, live.now, history));
	const picked = $derived(
		rows.find((r) => r.id === page.url.searchParams.get('topic')) ?? rows.at(0)
	);
	const stories = $derived.by(() => {
		const ids = new Set(picked?.items.map((i) => i.id));
		return world.stories.filter((s) => s.items.some((i) => ids.has(i.id)));
	});

	/** Color step from 0 to 4. Worldwide counts compare each hour with the topic's own average. */
	function step(row: TopicRow, n: number): number {
		if (n === 0) return 0;
		if (row.unit === 'headlines') return Math.min(4, n);
		const average = row.hourly.reduce((a, b) => a + b, 0) / row.hourly.length;
		const ratio = n / average;
		return ratio < 0.7 ? 1 : ratio < 1.1 ? 2 : ratio < 1.6 ? 3 : 4;
	}

	const legend = $derived(
		history
			? ['None', 'Below average', 'About average', 'Above average', 'Far above']
			: ['None', '1', '2', '3', '4 or more']
	);

	function change(row: TopicRow): string {
		const diff = row.recent - row.previous;
		return diff === 0 ? 'Same' : `${diff > 0 ? '+' : '−'}${count(Math.abs(diff))}`;
	}
	const percent = (n: number) => `${Math.round(n * 100)}%`;
	const choose = (id: string) =>
		void goto(`${base}/topics?topic=${id}`, { keepFocus: true, noScroll: true });
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Topics</h1>
			<p>
				{history
					? 'Articles worldwide each hour, counted by GDELT.'
					: 'Headlines each hour in the news feeds. Early hours may be low, because some feeds only list their newest items.'}
			</p>
		</div>
		<ul class="legend" aria-label={history ? 'Articles per hour' : 'Headlines per hour'}>
			{#each legend as text, i (text)}<li><i class="s{i}"></i>{text}</li>{/each}
		</ul>
	</div>

	{#if rows.length === 0}
		<p class="empty">
			{live.ready ? 'No tracked topic is in the headlines right now.' : 'Loading headlines…'}
		</p>
	{:else}
		<div class="columns">
			<div class="scroll">
				<table>
					<thead>
						<tr>
							<th scope="col">Topic</th>
							<th scope="col" class="day">
								<span class="hours">
									{#each [0, 6, 12, 18] as i (i)}<span>{hourLabel(i, end)}</span>{/each}
								</span>
							</th>
							<th scope="col" class="num">6 hours</th>
							<th scope="col" class="num">Change</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as row (row.id)}
							<tr class:picked={row.id === picked?.id}>
								<th scope="row"><button onclick={() => choose(row.id)}>{row.name}</button></th>
								<td class="day">
									<div class="cells">
										{#each row.hourly as n, i (i)}
											<i class="s{step(row, n)}" title="{hourLabel(i, end)}: {count(n)} {row.unit}"
											></i>
										{/each}
									</div>
								</td>
								<td class="num">{count(row.recent)}</td>
								<td class="num quiet">{change(row)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			{#if picked}
				<section aria-label={picked.name}>
					<h2>{picked.name}</h2>
					<p class="facts">
						{count(picked.recent)}
						{picked.unit} in the last 6 hours, {count(picked.previous)} in the 6 before.
						{#if picked.items.length > 0}
							Of {picked.items.length} headlines in the feeds, {percent(picked.tone.negative)} use negative
							words and {percent(picked.tone.positive)} positive ones.
						{/if}
					</p>
					<HourChart counts={picked.hourly} now={end} label="{picked.name} per hour" />
					<div class="stories">
						{#each stories.slice(0, 12) as story (story.id)}
							<StoryItem {story} oncountry={(c) => void goto(`${base}/?country=${c}`)} />
						{:else}
							<p class="empty">
								Counted worldwide, but not in the headlines of the news feeds today.
							</p>
						{/each}
					</div>
				</section>
			{/if}
		</div>
	{/if}
</div>

<style>
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 400px;
		gap: 48px;
		align-items: start;
	}

	.scroll {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th,
	td {
		padding: 6px 0;
		border-bottom: 1px solid var(--line);
		font-weight: 400;
		text-align: left;
		white-space: nowrap;
	}

	thead th {
		color: var(--ink-3);
		font-size: 13px;
	}

	tbody th {
		padding-right: 20px;
	}

	tbody button {
		padding: 5px 0;
		font-size: 15px;
	}

	tbody button:hover {
		text-decoration: underline;
	}

	.picked button {
		font-weight: 600;
	}

	.picked th,
	.picked td {
		border-color: var(--ink-3);
	}

	.day {
		width: 60%;
		min-width: 340px;
	}

	.hours {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
	}

	.cells {
		display: grid;
		grid-template-columns: repeat(24, 1fr);
		gap: 2px;
	}

	.cells i {
		height: 26px;
		border-radius: 3px;
	}

	.num {
		padding-left: 20px;
		text-align: right;
	}

	.quiet {
		color: var(--ink-2);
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
		color: var(--ink-2);
		font-size: 13px;
	}

	.legend i {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 6px;
		border-radius: 3px;
		vertical-align: -1px;
	}

	h2 {
		font-size: 20px;
	}

	.facts {
		margin: 6px 0 16px;
		color: var(--ink-2);
	}

	.stories {
		margin-top: 8px;
	}

	@media (max-width: 1100px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
			gap: 32px;
		}
	}

	@media (max-width: 760px) {
		/* Topic names stay in view when the table scrolls sideways */
		tbody th,
		thead th:first-child {
			position: sticky;
			left: 0;
			background: var(--bg);
			max-width: 128px;
			white-space: normal;
		}

		tbody button {
			text-align: left;
		}
	}
</style>
