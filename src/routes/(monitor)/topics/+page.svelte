<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { count, hourLabel, hourlyCounts, sum, toneOf } from '$lib/monitor/derive';
	import { compare, dailyShare, describeComparison, type Comparison } from '$lib/archive/baseline';
	import { archive } from '$lib/monitor/archive.svelte';
	import { unusualCountries } from '$lib/monitor/briefing';
	import { live } from '$lib/monitor/live.svelte';
	import { KINDS, SERIOUS, type Kind } from '$lib/monitor/events';
	import { COUNTRIES } from '$lib/monitor/countries';
	import Attention from '$lib/monitor/ui/Attention.svelte';
	import BarList from '$lib/monitor/ui/BarList.svelte';
	import DayChart from '$lib/monitor/ui/DayChart.svelte';
	import TrendTag from '$lib/monitor/ui/TrendTag.svelte';
	import HourGrid from '$lib/monitor/ui/HourGrid.svelte';
	import HourChart from '$lib/monitor/ui/HourChart.svelte';
	import StoryItem from '$lib/monitor/ui/StoryItem.svelte';
	import { tagsFor } from '$lib/monitor/tags';
	import { myTopics } from '$lib/monitor/topics.svelte';
	import { world } from '$lib/monitor/world.svelte';
	import { monthName } from '$lib/monitor/signs';
	import { nameOf } from '$lib/monitor/situations';

	const history90 = $derived(archive.history);
	const everywhere = COUNTRIES.map((c) => c.code);
	const world90 = $derived(history90 ? dailyShare(history90, 'conflict', everywhere) : []);
	const protest90 = $derived(history90 ? dailyShare(history90, 'protest', everywhere) : []);
	const worldNow = $derived(compare(history90, 'conflict', everywhere));
	const protestNow = $derived(compare(history90, 'protest', everywhere));
	const unusual = $derived(unusualCountries(history90, new Set()));
	const today = (c: Comparison | null) =>
		c && history90?.now ? (1000 * c.now) / history90.now.total : undefined;
	/** Hostile acts between two countries, this week against the weeks before */
	const rivals = $derived(
		(history90?.pairs ?? [])
			.map((p) => {
				const total = (from: number, to?: number) => sum(p.days.slice(from, to));
				const week = total(-7);
				const usual = Math.round(total(-35, -7) / 4);
				return { key: `${p.a}-${p.b}`, a: p.a, b: p.b, week, usual };
			})
			.sort((a, b) => b.week - a.week)
			.slice(0, 14)
			.map((p) => ({
				key: p.key,
				name: nameOf([p.a, p.b]),
				value: p.week,
				note: `usual ${count(p.usual)}`
			}))
	);

	const deaths = $derived(archive.signals?.deaths);
	const deadliest = $derived(
		Object.entries(deaths?.countries ?? {})
			.filter(([, d]) => d[1] > 0)
			.sort((a, b) => b[1][1] - a[1][1])
			.slice(0, 12)
			.map(([code, d]) => ({
				key: code,
				name: nameOf([code]),
				value: d[1],
				note: `before ${count(d[3])}`
			}))
	);
	/** Much more heat than on a usual day, leaving out places with a handful of fires */
	const burning = $derived(
		Object.entries(archive.signals?.fires?.countries ?? {})
			.filter(([, [now, usual]]) => now >= 60 && now > usual * 2)
			.sort((a, b) => b[1][0] - a[1][0])
			.slice(0, 12)
			.map(([code, [now, usual]]) => ({
				key: code,
				name: nameOf([code]),
				value: now,
				note: `usual ${count(usual)}`
			}))
	);

	const open = (code: string) => void goto(`${base}/?country=${code}`);
	const openPair = (pair: string) => void goto(`${base}/situation?id=${pair}`);
	const search = (words: string) => void goto(`${base}/stories?q=${encodeURIComponent(words)}`);

	const busiest = $derived(
		[...world.rows].sort((a, b) => b.headlines - a.headlines).filter((r) => r.headlines > 0)
	);
	const rising = $derived(
		[...world.rising]
			.sort((a, b) => b.recent - a.recent)
			.map((r) => ({
				key: r.name,
				name: r.name,
				value: r.recent,
				note: r.expected < 0.5 ? 'new' : `usual ${Math.round(r.expected)}`
			}))
	);
	const pairs = $derived(
		world.pairs.slice(0, 14).map((p) => ({
			key: p.a + p.b,
			name: nameOf([p.a, p.b]),
			value: p.stories,
			part: p.serious
		}))
	);
	const kinds = $derived(
		(Object.keys(KINDS) as Kind[])
			.map((kind) => {
				const items = world.feed.filter((i) => tagsFor(i.title).kinds.includes(kind));
				return { kind, total: items.length, hourly: hourlyCounts(items, live.now) };
			})
			.filter((k) => k.total > 0)
			.sort((a, b) => b.total - a.total)
	);

	/** The reader's topics first, then those the headlines share */
	const own = $derived(
		(world.focused ? world.focus : world.mine).map((v) => ({
			...v,
			id: v.topic.id,
			name: v.topic.name
		}))
	);
	const rows = $derived([...own, ...world.topics]);
	const picked = $derived(
		rows.find((r) => r.id === page.url.searchParams.get('topic')) ?? rows.at(0)
	);
	const tone = $derived(toneOf(picked?.items ?? []));
	const isOwn = $derived(own.some((o) => o.id === picked?.id));
	const fields = $derived({
		name: picked?.name ?? '',
		words: [picked?.name ?? ''],
		not: [],
		countries: []
	});
	const stories = $derived.by(() => {
		const view = own.find((o) => o.id === picked?.id);
		if (view) return view.stories;
		const ids = new Set(picked?.items.map((i) => i.id));
		return world.stories.filter((s) => s.items.some((i) => ids.has(i.id)));
	});

	/** Color step from 0 to 4 */
	const step = (n: number) => Math.min(4, Math.ceil(n / 2));
	const LEGEND = ['None', '1–2', '3–4', '5–6', '7 or more'];

	function change(row: { recent: number; previous: number }): string {
		const diff = row.recent - row.previous;
		return diff === 0 ? 'Same' : `${diff > 0 ? '+' : '−'}${count(Math.abs(diff))}`;
	}
	const percent = (n: number) => `${Math.round(n * 100)}%`;
	const choose = (id: string) =>
		void goto(`${base}/topics?topic=${encodeURIComponent(id)}`, {
			keepFocus: true,
			noScroll: true
		});
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Trends</h1>
			<p>
				{world.focused
					? `What the news on ${world.focusName} is made of, over the last 24 hours.`
					: 'What is changing in the world, over three months and over the last 24 hours.'}
			</p>
		</div>
	</div>

	{#if history90 && worldNow && protestNow && !world.focused}
		<div class="two">
			<section aria-label="World tension">
				<div class="top">
					<h2>Reports of violence worldwide</h2>
					<TrendTag trend={worldNow.trend} />
				</div>
				<p class="facts">
					{count(worldNow.now)} reports of violence in 24 hours, {describeComparison(worldNow)}.
				</p>
				<DayChart
					days={history90.days}
					values={world90}
					today={today(worldNow)}
					height={150}
					label="Reports of violence, share of all events"
				/>
			</section>
			<section aria-label="Protests worldwide">
				<div class="top">
					<h2>Reports of protests worldwide</h2>
					<TrendTag trend={protestNow.trend} />
				</div>
				<p class="facts">
					{count(protestNow.now)} reports of protests in 24 hours, {describeComparison(protestNow)}.
				</p>
				<DayChart
					days={history90.days}
					values={protest90}
					today={today(protestNow)}
					height={150}
					label="Reports of protests, share of all events"
				/>
			</section>
		</div>
		<div class="two">
			<section aria-label="Out of the ordinary">
				<h2>Out of the ordinary</h2>
				<p class="facts">Where reports of violence differ most from the last 30 days.</p>
				<ul class="unusual">
					{#each unusual.slice(0, 12) as u (u.code)}
						<li>
							<button onclick={() => open(u.code)}>{u.name}</button>
							<TrendTag trend={u.trend} />
							<span>{count(u.stands.now)}, usually {count(u.stands.usual)}</span>
						</li>
					{:else}
						<li>No country stands out today.</li>
					{/each}
				</ul>
			</section>
			<section aria-label="Hostile acts between countries">
				<h2>Hostile acts between countries</h2>
				<p class="facts">Attacks, threats and pressure recorded this week, next to a usual week.</p>
				<BarList rows={rivals} label="Hostile acts between countries" onpick={openPair} />
			</section>
		</div>
	{/if}

	{#if deaths && deadliest.length > 0 && !world.focused}
		<div class="two">
			<section aria-label="Deaths in conflict">
				<h2>Deaths in conflict, {monthName(deaths.month)}</h2>
				<p class="facts">
					The best estimate for each event, checked by researchers in Uppsala, next to the month
					before.
				</p>
				<BarList rows={deadliest} label="Deaths in conflict" onpick={open} />
			</section>
			<section aria-label="More fires than usual">
				<h2>More fires than usual</h2>
				<p class="facts">
					Hot spots seen by satellite in 24 hours, where there are at least twice the usual. Most
					are farm or forest fires.
				</p>
				{#if burning.length > 0}
					<BarList rows={burning} label="More fires than usual" onpick={open} />
				{:else}
					<p class="empty">No country stands out today.</p>
				{/if}
			</section>
		</div>
	{/if}

	{#if world.feed.length > 0}
		<section class="wide" aria-label="Where the attention is">
			<h2>Where the attention is</h2>
			<p class="facts">Bigger means more headlines. Select a country to open it.</p>
			<Attention rows={busiest.slice(0, 60)} onpick={open} />
		</section>

		<div class="three">
			<section aria-label="Names on the rise">
				<h2>Names on the rise</h2>
				<p class="facts">Headlines in the last 6 hours, next to what is usual today.</p>
				{#if rising.length > 0}
					<BarList rows={rising} label="Names on the rise" onpick={search} />
				{:else}
					<p class="empty">Nothing stands out from the rest of the day.</p>
				{/if}
			</section>
			<section aria-label="Named together">
				<h2>Named together</h2>
				<p class="facts">Stories that mention both countries. Orange is conflict or unrest.</p>
				<BarList rows={pairs} label="Countries named together" />
			</section>
			<section aria-label="Countries by the hour">
				<h2>Countries by the hour</h2>
				<p class="facts">When each country was in the news.</p>
				<HourGrid
					rows={busiest.slice(0, 16).map((r) => ({ key: r.code, name: r.name, hourly: r.hourly }))}
					now={live.now}
					onpick={open}
				/>
			</section>
		</div>

		<section class="wide" aria-label="Kinds of event">
			<h2>Kinds of event</h2>
			<p class="facts">Headlines per hour. Each chart has its own scale.</p>
			<div class="kinds">
				{#each kinds as k (k.kind)}
					<a href="{base}/stories?kind={k.kind}">
						<h3>{KINDS[k.kind]} <span>{k.total}</span></h3>
						<HourChart
							counts={k.hourly}
							marked={SERIOUS.has(k.kind) ? k.hourly : undefined}
							now={live.now}
							height={48}
							label={KINDS[k.kind]}
						/>
					</a>
				{/each}
			</div>
		</section>
	{/if}

	<div class="page-head">
		<div>
			<h2>
				{own.length > 0 ? 'Your topics, and others in the headlines' : 'Topics in the headlines'}
			</h2>
			<p>
				{#if own.length > 0}Yours come first. The others are{:else}These are{/if} people, places and groups
				that at least three outlets named in the last 24 hours.
			</p>
		</div>
		<ul class="legend" aria-label="Headlines per hour">
			{#each LEGEND as text, i (text)}<li><i class="s{i}"></i>{text}</li>{/each}
		</ul>
	</div>

	{#if rows.length === 0}
		<p class="empty">
			{live.ready ? 'No name is shared by enough headlines right now.' : 'Loading headlines…'}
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
									{#each [0, 6, 12, 18] as i (i)}<span>{hourLabel(i, live.now)}</span>{/each}
								</span>
							</th>
							<th scope="col" class="num">6 hours</th>
							<th scope="col" class="num">Change</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as row (row.id)}
							<tr class:picked={row.id === picked?.id} class:own={own.some((o) => o.id === row.id)}>
								<th scope="row"><button onclick={() => choose(row.id)}>{row.name}</button></th>
								<td class="day">
									<div class="cells">
										{#each row.hourly as n, i (i)}
											<i class="s{step(n)}" title="{hourLabel(i, live.now)}: {count(n)} headlines"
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
					<div class="top">
						<h2>{picked.name}</h2>
						{#if isOwn}
							<a href="{base}/my-topics">Edit</a>
						{:else if !myTopics.find(fields)}
							<button class="button" onclick={() => myTopics.add(fields)}>Add to my topics</button>
						{/if}
					</div>
					<p class="facts">
						{count(picked.recent)}
						headlines in the last 6 hours, {count(picked.previous)} in the 6 before.
						{#if picked.items.length > 0}
							Of {picked.items.length} headlines in 24 hours, {percent(tone.negative)} use negative words
							and {percent(tone.positive)} positive ones.
						{/if}
					</p>
					<HourChart counts={picked.hourly} now={live.now} label="{picked.name} per hour" />
					<div class="stories">
						{#each stories.slice(0, 12) as story (story.id)}
							<StoryItem {story} oncountry={(c) => void goto(`${base}/?country=${c}`)} />
						{/each}
					</div>
				</section>
			{/if}
		</div>
	{/if}
</div>

<style>
	.two {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 32px 48px;
		margin-bottom: 44px;
	}

	.top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
	}

	.unusual li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 100px 130px;
		align-items: center;
		gap: 12px;
		padding: 9px 0;
		border-bottom: 1px solid var(--line);
	}

	.unusual button {
		text-align: left;
	}

	.unusual button:hover {
		text-decoration: underline;
	}

	.unusual li > span:last-child {
		color: var(--ink-3);
		text-align: right;
	}

	@media (max-width: 820px) {
		.two {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.wide,
	.three {
		margin-bottom: 48px;
	}

	.three {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(0, 1.5fr);
		gap: 40px 48px;
	}

	.kinds {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 28px 40px;
	}

	.kinds a:hover {
		text-decoration: none;
	}

	.kinds a:hover h3 {
		text-decoration: underline;
	}

	.kinds h3 {
		margin-bottom: 8px;
		font-size: 14px;
		font-weight: 500;
	}

	.kinds span {
		color: var(--ink-3);
	}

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

	.own th {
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
		border-radius: var(--radius);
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
		border-radius: var(--radius);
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
		.three,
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
