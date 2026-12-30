<!-- Everything the monitor knows about one country. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { dailyShare, describeComparison } from '$lib/archive/baseline';
	import { archive } from '../archive.svelte';
	import { ADVICE_TEXT, adviceLink } from '../advice';
	import { findCountries } from '../countries';
	import type { FactKey } from '$lib/archive/types';
	import { ago, count } from '../derive';
	import { chance, outcomesOf } from '../odds';
	import { reportsOf } from '../briefing';
	import { live } from '../live.svelte';
	import { watchList } from '../watch.svelte';
	import type { CountryRow } from '../rate';
	import { signsFor } from '../signs';
	import { world } from '../world.svelte';
	import ChangeItem from './ChangeItem.svelte';
	import Signs from './Signs.svelte';
	import DayChart from './DayChart.svelte';
	import HourChart from './HourChart.svelte';
	import LevelTag from './LevelTag.svelte';
	import LoggedEvents from './LoggedEvents.svelte';
	import StoryItem from './StoryItem.svelte';
	import TrendTag from './TrendTag.svelte';

	interface Props {
		row: CountryRow;
		onclose?: () => void;
		oncountry?: (code: string) => void;
	}

	let { row, onclose, oncountry }: Props = $props();

	const STORIES = 8;

	const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
	const percent = (n: number) => `${n.toFixed(1).replace('-', '−')}%`;
	const dollars = (n: number) => `$${compact.format(n)}`;

	const FACTS: Array<[FactKey, string, (n: number) => string]> = [
		['population', 'Population', (n) => compact.format(n)],
		['gdp', 'GDP', dollars],
		['growth', 'GDP growth', percent],
		['inflation', 'Inflation', percent],
		['military', 'Military spending', dollars],
		['militaryShare', 'Share of GDP', percent],
		['refugees', 'Refugees from here', (n) => compact.format(n)]
	];

	const facts = $derived(
		FACTS.flatMap(([key, label, format]) => {
			const fact = archive.signals?.facts?.[row.code]?.[key];
			return fact ? [{ label, value: format(fact[0]), year: fact[1] }] : [];
		})
	);
	const advice = $derived(world.advice[row.code]);
	const logged = $derived(
		world.dayLog
			.filter((e) => findCountries(`${e.topic}. ${e.text}`).includes(row.code))
			.slice(0, 5)
	);
	const outbreaks = $derived(
		world.outbreaks.filter((o) => o.countries.includes(row.code)).slice(0, 4)
	);
	const odds = $derived(
		live.predictions.filter((p) => findCountries(p.question).includes(row.code)).slice(0, 4)
	);
	const history = $derived(archive.history);
	const situations = $derived(
		world.situations
			.filter((s) => s.countries.includes(row.code) && s.stories.length > 1)
			.slice(0, 3)
	);
	const signs = $derived(signsFor([row.code], archive.signals));
	const changes = $derived(
		archive.changes.filter((c) => c.countries.includes(row.code)).slice(0, 4)
	);
	const following = $derived(watchList.hasCountry(row.code));
</script>

<section class="country" aria-label={row.name}>
	<header>
		<div>
			<h1>{row.name}</h1>
			<p class="where">{row.capital}, {row.region}</p>
		</div>
		{#if onclose}<button class="close" onclick={onclose}>Close</button>{/if}
	</header>

	<div class="status">
		<LevelTag level={row.level} />
		<button
			class="button follow"
			aria-pressed={following}
			onclick={() => watchList.toggleCountry(row.code)}>{following ? 'Following' : 'Follow'}</button
		>
	</div>
	{#if row.reasons.length > 0}
		<ul class="reasons">
			{#each row.reasons as reason (reason)}<li>{reason}</li>{/each}
		</ul>
	{/if}

	{#if situations.length > 0}
		<p class="part">
			Part of
			{#each situations as s, i (s.id)}{i > 0 ? '; ' : ''}<a
					class="link"
					href="{base}/situation?id={s.id}">{s.name}</a
				>{/each}
		</p>
	{/if}

	{#if history?.now && row.violence && (row.violence.now > 2 || row.violence.usual > 2)}
		<div class="block">
			<div class="top">
				<h2>Reports of violence, three months</h2>
				<TrendTag trend={row.violence.trend} />
			</div>
			<p class="fact">
				{reportsOf(row.violence.now)} in 24 hours, {describeComparison(row.violence)}.
			</p>
			<DayChart
				days={history.days}
				values={dailyShare(history, 'conflict', [row.code])}
				today={(1000 * row.violence.now) / history.now.total}
				height={92}
				label="Reports of violence in {row.name}, share of all events worldwide"
			/>
		</div>
	{/if}

	{#if changes.length > 0}
		<div class="block">
			<h2>What changed</h2>
			{#each changes as change (change.id)}<ChangeItem {change} />{/each}
		</div>
	{/if}

	{#if signs.length > 0}
		<div class="block">
			<h2>Beyond the news</h2>
			<Signs {signs} />
		</div>
	{/if}

	{#if row.headlines > 0}
		<div class="block">
			<h2>{count(row.headlines)} {row.headlines === 1 ? 'headline' : 'headlines'} in 24 hours</h2>
			{#if row.articles > row.headlines}
				<p class="fact">Named in {count(row.articles)} articles worldwide, in every language.</p>
			{/if}
			<HourChart counts={row.hourly} now={live.now} height={48} label="Headlines per hour" />
			{#each row.stories.slice(0, STORIES) as story (story.id)}
				<StoryItem {story} {oncountry} without={row.code} />
			{/each}
			{#if row.stories.length > STORIES}
				<p class="more">
					<a href="{base}/stories?country={row.code}">All {row.stories.length} stories</a>
				</p>
			{/if}
		</div>
	{:else if live.ready}
		<p class="empty">No headlines name {row.name} in the last 24 hours.</p>
	{/if}

	{#if logged.length > 0}
		<div class="block">
			<h2>Recent events</h2>
			<LoggedEvents events={logged} />
		</div>
	{/if}

	{#if row.disasters.length > 0}
		<div class="block">
			<h2>Natural disasters</h2>
			<ul class="list">
				{#each row.disasters.slice(0, 5) as d (d.id)}
					<li>
						<a href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a>
						<p class="meta"><span>{d.alert} alert</span><span>started {ago(d.from)}</span></p>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if outbreaks.length > 0}
		<div class="block">
			<h2>Disease outbreaks</h2>
			<ul class="list">
				{#each outbreaks as o (o.id)}
					<li>
						<a href={o.url} target="_blank" rel="noopener noreferrer">{o.disease}</a>
						<p class="meta"><span>WHO notice, {ago(o.time)}</span></p>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if odds.length > 0}
		<div class="block">
			<h2>Prediction markets</h2>
			<ul class="list">
				{#each odds as p (p.id)}
					<li>
						<a href={p.url} target="_blank" rel="noopener noreferrer">{p.question}</a>
						{#each outcomesOf(p).slice(0, 1) as o (o.title)}
							<p class="meta"><span>{o.title}: {chance(o.price)}</span></p>
						{/each}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if advice}
		<div class="block">
			<h2>UK travel advice</h2>
			<p>
				{ADVICE_TEXT[advice.level]}.
				<a class="link" href={adviceLink(advice)} target="_blank" rel="noopener noreferrer"
					>Read on GOV.UK</a
				>
			</p>
		</div>
	{/if}

	{#if facts.length > 0}
		<div class="block">
			<h2>Key figures</h2>
			<dl>
				{#each facts as f (f.label)}
					<div>
						<dt>{f.label}</dt>
						<dd>{f.value}<span>{f.year}</span></dd>
					</div>
				{/each}
			</dl>
			<p class="credit">World Bank, CC BY 4.0</p>
		</div>
	{/if}
</section>

<style>
	header,
	.status {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 12px;
	}

	.status {
		align-items: center;
		margin-top: 14px;
	}

	.where,
	.close {
		color: var(--ink-2);
	}

	.close {
		padding: 6px 0;
	}

	.close:hover {
		color: var(--ink);
	}

	.follow {
		height: 32px;
	}

	.reasons {
		margin-top: 10px;
		color: var(--ink-2);
	}

	.reasons li {
		padding: 3px 0;
	}

	.part {
		margin-top: 12px;
		color: var(--ink-2);
	}

	.top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
	}

	.fact {
		margin: -6px 0 14px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.block {
		margin-top: 24px;
		padding-top: 18px;
		border-top: 1px solid var(--line);
	}

	h2 {
		margin-bottom: 10px;
	}

	.list li {
		padding: 9px 0;
		border-bottom: 1px solid var(--line);
	}

	.more {
		padding-top: 12px;
	}

	.more a,
	.link {
		color: var(--accent);
	}

	dl {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 14px 16px;
	}

	dt,
	.credit {
		color: var(--ink-3);
		font-size: 13px;
	}

	dd {
		font-size: 17px;
	}

	dd span {
		margin-left: 6px;
		color: var(--ink-3);
		font-size: 12px;
	}

	.credit {
		margin-top: 14px;
	}
</style>
