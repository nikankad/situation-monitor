<script lang="ts">
	import MarketTable from '$lib/designs/MarketTable.svelte';
	import { findCountries } from '$lib/monitor/countries';
	import { contractTitle, formatChange, formatMillions, formatPrice } from '$lib/monitor/derive';
	import { kindsOf } from '$lib/monitor/events';
	import { chance, outcomesOf } from '$lib/monitor/odds';
	import { live } from '$lib/monitor/live.svelte';
	import Spark from '$lib/monitor/ui/Spark.svelte';
	import { world as monitor } from '$lib/monitor/world.svelte';

	const charted = $derived(live.markets.filter((m) => m.history?.length));
	const exchange = $derived(live.markets.filter((m) => !m.history?.length));

	let allOdds = $state(false);
	// World affairs first; the busiest questions are often about sport, weather or token prices
	/** Questions and contracts on the topics shown */
	const wanted = $derived(
		live.predictions.filter((p) => monitor.matches(p.question, findCountries(p.question)))
	);
	const contracts = $derived(
		live.contracts.filter((c) => {
			const text = `${c.description} ${c.vendor} ${c.agency}`;
			return monitor.matches(text, findCountries(text));
		})
	);
	const world = $derived(
		live.predictions.filter(
			(p) => findCountries(p.question).length > 0 || kindsOf(p.question).length > 0
		)
	);
	const odds = $derived(
		allOdds || (world.length === 0 && !monitor.focused)
			? live.predictions
			: monitor.focused
				? wanted
				: world
	);
	const until = (date: string) =>
		new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Markets</h1>
			<p>Prices, what traders think will happen, and what the US government is buying.</p>
		</div>
	</div>

	<div class="columns">
		<section>
			<h2>Metals and crypto</h2>
			{#if charted.length > 0}
				<ul class="prices">
					{#each charted as m (m.symbol)}
						<li>
							<span>{m.name}</span>
							<Spark values={m.history!.map((p) => p.price)} label="{m.name}, last 7 days" />
							<b>{formatPrice(m.price)}</b>
							<span class:up={m.changePercent > 0} class:down={m.changePercent < 0}
								>{formatChange(m.changePercent)}</span
							>
						</li>
					{/each}
				</ul>
				<p class="note">
					US dollars. Lines show 7 days, changes 24 hours. Gold and silver are the prices of tokens
					that each stand for an ounce of metal.
				</p>
			{:else}
				<p class="empty">
					{live.marketsLoaded ? 'CoinGecko is not answering.' : 'Loading prices…'}
				</p>
			{/if}

			<h2>Currencies against the dollar</h2>
			{#if monitor.currencies.length > 0}
				<ul class="prices">
					{#each monitor.currencies as c (c.code)}
						<li>
							<span>{c.name}</span>
							<Spark values={c.history} label="{c.name} against the dollar, last 30 days" />
							<b>{c.rate < 10 ? c.rate.toFixed(3) : formatPrice(c.rate)}</b>
							<span class:up={c.change > 0.05} class:down={c.change < -0.05}
								>{formatChange(c.change)}</span
							>
						</li>
					{/each}
				</ul>
				<p class="note">
					How many buy one dollar on {until(monitor.currencies[0].day)}, and how much each gained or
					lost in 30 days. Weakest first.
				</p>
			{:else}
				<p class="empty">Waiting for the European Central Bank rates.</p>
			{/if}

			<h2>Stocks and commodities</h2>
			{#if exchange.length > 0}
				<MarketTable markets={exchange} />
				<p class="note">Shown through the funds that follow them, named in brackets.</p>
			{:else}
				<p class="empty">
					{live.marketsLoaded
						? 'No prices. These need a free Finnhub key, set as VITE_FINNHUB_API_KEY when the site is built.'
						: 'Loading prices…'}
				</p>
			{/if}
		</section>

		<section>
			<div class="head">
				<h2>Prediction markets</h2>
				{#if world.length > 0 || monitor.focused}
					<div class="segments" role="group" aria-label="Questions">
						<button aria-pressed={!allOdds} onclick={() => (allOdds = false)}
							>{monitor.focused ? 'My topics' : 'World affairs'}</button
						>
						<button aria-pressed={allOdds} onclick={() => (allOdds = true)}>All</button>
					</div>
				{/if}
			</div>
			<ul>
				{#each odds as p (p.id)}
					<li>
						<a href={p.url} target="_blank" rel="noopener noreferrer">{p.question}</a>
						{#each outcomesOf(p).slice(0, 3) as o (o.title)}
							<div class="outcome">
								<span>{o.title}</span>
								<span class="track"><span class="fill" style="width: {o.price * 100}%"></span></span
								>
								<b>{chance(o.price)}</b>
							</div>
						{/each}
						<p class="meta">
							<span>{formatMillions(p.volume)} traded</span>
							{#if p.endDate}<span>closes {until(p.endDate)}</span>{/if}
						</p>
					</li>
				{:else}
					<li class="empty">
						{live.predictions.length > 0
							? `No open question is about ${monitor.focusName}.`
							: live.miscLoaded
								? 'Polymarket is not answering.'
								: 'Loading…'}
					</li>
				{/each}
			</ul>
		</section>

		<section>
			<h2>US government contracts</h2>
			<ul>
				{#each contracts as c (c.id)}
					<li>
						<a href={c.url} target="_blank" rel="noopener noreferrer"
							>{contractTitle(c.description)}</a
						>
						<p class="meta">
							<span class="amount">{formatMillions(c.amount)}</span><span>{c.vendor}</span>
							<span>{c.agency}</span>
						</p>
					</li>
				{:else}
					<li class="empty">
						{live.contracts.length > 0
							? `No new contract mentions ${monitor.focusName}.`
							: live.miscLoaded
								? 'USAspending is not answering.'
								: 'Loading…'}
					</li>
				{/each}
			</ul>
		</section>
	</div>
</div>

<style>
	.prices li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 96px 72px 58px;
		align-items: center;
		gap: 12px;
		padding: 6px 0;
		text-align: right;
	}

	.prices li > :first-child {
		overflow: hidden;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.prices b {
		font-weight: 500;
	}

	.up {
		color: var(--up);
	}

	.down {
		color: var(--down);
	}

	.columns {
		/* Names the shared market table expects */
		--rule: var(--line);
		--track: var(--raise);
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 48px;
	}

	h2 {
		margin-bottom: 8px;
		font-size: 17px;
	}

	section > h2:not(:first-child) {
		margin-top: 32px;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	li {
		padding: 13px 0;
		border-bottom: 1px solid var(--line);
	}

	li > a {
		font-weight: 500;
	}

	.outcome {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 90px 64px;
		align-items: center;
		gap: 10px;
		margin-top: 5px;
		color: var(--ink-2);
	}

	.outcome > span:first-child {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.track {
		height: 6px;
		border-radius: var(--radius);
		background: var(--raise);
	}

	.fill {
		display: block;
		height: 100%;
		border-radius: var(--radius);
		background: var(--news-3);
	}

	b {
		color: var(--ink);
		font-weight: 500;
		text-align: right;
	}

	.meta {
		margin-top: 5px;
	}

	.amount {
		color: var(--ink);
	}

	.note {
		margin-top: 8px;
		color: var(--ink-3);
		font-size: 13px;
	}

	@media (max-width: 1100px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
			gap: 40px;
		}
	}
</style>
