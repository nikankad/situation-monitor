<!-- One situation in full: how it compares with usual, what happened, and who says what. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { dailyShare } from '$lib/archive/baseline';
	import { archive } from '$lib/monitor/archive.svelte';
	import { earlier, marketsFor, newest, sidesOf, violenceSentence } from '$lib/monitor/briefing';
	import { ago, count, hasPublishTime, hourlyCounts } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import { chance, outcomesOf } from '$lib/monitor/odds';
	import { signsFor } from '$lib/monitor/signs';
	import Signs from '$lib/monitor/ui/Signs.svelte';
	import { matchSituation } from '$lib/monitor/situations';
	import DayChart from '$lib/monitor/ui/DayChart.svelte';
	import EventItem from '$lib/monitor/ui/EventItem.svelte';
	import HourChart from '$lib/monitor/ui/HourChart.svelte';
	import LevelTag from '$lib/monitor/ui/LevelTag.svelte';
	import TrendTag from '$lib/monitor/ui/TrendTag.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const FIRST = 12;

	const situation = $derived(
		matchSituation(page.url.searchParams.get('id') ?? '', world.situations)
	);
	let order = $state<'reach' | 'time'>('reach');
	let all = $state(false);

	const events = $derived.by(() => {
		if (!situation) return [];
		return order === 'reach'
			? situation.events
			: [...situation.events].sort((a, b) => b.lastSeen - a.lastSeen);
	});
	const sentence = $derived(situation && violenceSentence(situation));
	const latest = $derived(situation && newest(situation.stories));
	const widest = $derived(Math.max(1, ...(situation?.events.map((e) => e.outlets) ?? [])));
	const sides = $derived(situation ? sidesOf(situation) : []);
	const markets = $derived(situation ? marketsFor(situation, live.predictions).slice(0, 5) : []);
	const before = $derived(situation ? earlier(situation, archive.days) : []);
	const hourly = $derived(
		hourlyCounts(situation?.stories.flatMap((s) => s.items).filter(hasPublishTime) ?? [], live.now)
	);

	/** The countries the violence is counted in. The United States is often only a party to it. */
	const places = $derived(
		situation && situation.countries.length > 1
			? situation.countries.filter((c) => c !== 'USA')
			: (situation?.countries ?? [])
	);
	const history = $derived(archive.history);
	const today = $derived(
		history?.now && situation?.violence
			? (1000 * situation.violence.now) / history.now.total
			: undefined
	);
	const signs = $derived(signsFor(places, archive.signals));
	const nameDay = (day: string) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
			weekday: 'long',
			day: 'numeric',
			month: 'long'
		});
</script>

<svelte:head><title>{situation?.name ?? 'Situation'} | Situation Monitor</title></svelte:head>

<div class="page detail">
	{#if !situation}
		<h1>Situation</h1>
		<p class="empty">
			{#if live.ready}
				Nothing in the last 24 hours matches this link. <a class="link" href="{base}/briefing"
					>See today's situations</a
				>
			{:else}
				Reading the news…
			{/if}
		</p>
	{:else}
		<header>
			<p><a class="link" href="{base}/briefing">Briefing</a></p>
			<div class="title">
				<h1>{situation.name}</h1>
				{#if situation.violence && sentence}<TrendTag trend={situation.violence.trend} />{/if}
			</div>
			<p class="summary">
				{situation.events.length}
				{situation.events.length === 1 ? 'development' : 'developments'} in 24 hours. The most widely
				reported ran in {count(widest)}
				{widest === 1 ? 'outlet' : 'outlets'}. {sentence ?? ''}
				{#if latest}
					Latest, {ago(latest.timestamp)}:
					<a href={latest.link} target="_blank" rel="noopener noreferrer">{latest.title}</a>
					({latest.source}).
				{/if}
			</p>
		</header>

		<div class="charts">
			{#if history && situation.violence && situation.serious > 0.2}
				<section aria-label="Three months of reported violence">
					<h2>Three months of reported violence</h2>
					<p class="facts">Share of all events reported worldwide that were violent and here.</p>
					<DayChart
						days={history.days}
						values={dailyShare(history, 'conflict', places)}
						{today}
						label="Reports of violence in {situation.name}"
					/>
				</section>
			{/if}
			<section aria-label="Headlines today">
				<h2>Headlines today</h2>
				<p class="facts">Each hour, from the outlets shown on this site.</p>
				<HourChart counts={hourly} now={live.now} height={86} label="Headlines per hour" />
			</section>
		</div>

		<div class="columns">
			<section aria-label="What happened">
				<div class="head">
					<h2>What happened</h2>
					<div class="segments" role="group" aria-label="Order">
						<button aria-pressed={order === 'reach'} onclick={() => (order = 'reach')}
							>Most reported</button
						>
						<button aria-pressed={order === 'time'} onclick={() => (order = 'time')}>Newest</button>
					</div>
				</div>
				{#each all ? events : events.slice(0, FIRST) as event (event.id)}
					<EventItem {event} />
				{/each}
				{#if !all && events.length > FIRST}
					<button class="button show" onclick={() => (all = true)}>Show all {events.length}</button>
				{/if}

				{#if before.length > 0}
					<h2 class="second">What led here</h2>
					{#each before as d (d.day)}
						<h3>{nameDay(d.day)}</h3>
						<ul class="list">
							{#each d.stories as s (s.link)}
								<li>
									<a href={s.link} target="_blank" rel="noopener noreferrer">{s.title}</a>
									<p class="meta"><span>{s.source}</span><span>{count(s.outlets)} outlets</span></p>
								</li>
							{/each}
						</ul>
					{/each}
				{/if}
			</section>

			<div>
				{#if signs.length > 0}
					<section class="signs" aria-label="Beyond the news">
						<h2>Beyond the news</h2>
						<Signs {signs} />
					</section>
				{/if}
				{#if sides.length > 0}
					<section aria-label="Who says what">
						<h2>Who says what</h2>
						<p class="facts">Reports by the outlet's home country, those involved first.</p>
						{#each sides as side (side.code)}
							<h3>
								{side.name}
								<span>{side.outlets} {side.outlets === 1 ? 'outlet' : 'outlets'}</span>
							</h3>
							<ul class="reports">
								{#each side.reports as r (r.id)}
									<li>
										<a href={r.link} target="_blank" rel="noopener noreferrer"
											><b>{r.source}</b>{#if r.state}
												<span class="state">government-run</span>{/if}
											{r.title}</a
										>
									</li>
								{/each}
							</ul>
						{/each}
					</section>
				{/if}

				<section class="second" aria-label="Countries involved">
					<h2>Countries involved</h2>
					<ul class="list">
						{#each situation.countries as code (code)}
							{@const row = world.byCode.get(code)}
							{#if row}
								<li class="country">
									<a href="{base}/?country={code}">{row.name}</a><LevelTag level={row.level} />
								</li>
							{/if}
						{/each}
					</ul>
				</section>

				{#if markets.length > 0}
					<section class="second" aria-label="Prediction markets">
						<h2>What bettors expect</h2>
						<ul class="list">
							{#each markets as p (p.id)}
								{@const top = outcomesOf(p)[0]}
								<li>
									<a href={p.url} target="_blank" rel="noopener noreferrer">{p.question}</a>
									{#if top}<p class="meta"><span>{top.title}: {chance(top.price)}</span></p>{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 20px;
		margin-top: 6px;
	}

	.detail h1 {
		font-size: 32px;
	}

	.link {
		color: var(--accent);
	}

	.summary {
		max-width: 76ch;
		margin-top: 12px;
		color: var(--ink-2);
		font-size: 16px;
		line-height: 1.5;
	}

	.summary a {
		color: var(--ink);
	}

	.detail h2 {
		font-size: 19px;
	}

	.facts {
		margin: 4px 0 16px;
		color: var(--ink-3);
		font-size: 13px;
	}

	.charts,
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: 32px 48px;
		margin-top: 32px;
		padding-top: 24px;
		border-top: 1px solid var(--line);
	}

	.charts section:only-child {
		grid-column: 1 / -1;
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.show {
		margin-top: 16px;
	}

	.signs {
		margin-bottom: 36px;
	}

	.second {
		margin-top: 36px;
	}

	.detail h3 {
		margin-top: 18px;
		font-size: 15px;
	}

	h3 span {
		margin-left: 6px;
		color: var(--ink-3);
		font-size: 13px;
		font-weight: 400;
	}

	.reports li {
		padding: 6px 0;
		color: var(--ink-2);
	}

	b {
		margin-right: 4px;
		color: var(--ink);
		font-weight: 600;
	}

	.state {
		margin-right: 4px;
		padding: 0 6px;
		border-radius: var(--radius);
		background: var(--raise);
		font-size: 12px;
		white-space: nowrap;
	}

	.list li {
		padding: 10px 0;
		border-bottom: 1px solid var(--line);
	}

	.country {
		display: flex;
		justify-content: space-between;
	}

	@media (max-width: 900px) {
		.charts,
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}

		.detail h1 {
			font-size: 26px;
		}
	}
</style>
