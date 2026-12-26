<!--
	Design E: Catch-up. One thing at a time, made for a phone.
	Answers "what did I miss?" Compares the time you were away with the same stretch before it.
	Without `since`, as on a first visit, it covers the last 6 hours.
-->
<script lang="ts">
	import HourBars from './HourBars.svelte';
	import {
		clock,
		count,
		countBetween,
		formatChange,
		formatPrice,
		groupStories,
		historyEnd,
		movers,
		topicRows
	} from '$lib/monitor/derive';
	import type { DesignProps } from '$lib/monitor/types';

	interface Props extends DesignProps {
		/** When the reader last looked, in ms. */
		since?: number;
	}

	let { news, markets, now, since, history, sample = false }: Props = $props();

	const HOUR = 60 * 60 * 1000;
	const MAX_TOPICS = 5;

	let step = $state(0);

	const end = $derived(historyEnd(history, now));
	/** Never more than a day, which is as far back as there is something to compare with. */
	const from = $derived(Math.max(since ?? 0, now - (since ? 24 : 6) * HOUR));
	const away = $derived(Math.max(1, Math.round((now - from) / HOUR)));
	/** Bars to highlight; fewer than `away` when the counts end before now. */
	const bars = $derived(Math.max(1, Math.round((end - from) / HOUR)));

	const changes = $derived(
		topicRows(news, now, history)
			.map((topic) => {
				const during = countBetween(topic, history, from, end);
				const before = countBetween(topic, history, from - (end - from), from);
				const change = during - before;
				return {
					topic,
					during,
					before,
					change,
					// Large topics move by hundreds; this puts big and small on the same footing
					weight: Math.abs(change) / Math.sqrt(during + before || 1),
					titles: groupStories(
						topic.items.filter((i) => i.timestamp >= from),
						now
					)
						.slice(0, 2)
						.map((s) => s.title)
				};
			})
			.filter((c) => c.titles.length > 0 && c.change !== 0)
			.sort((a, b) => b.weight - a.weight)
			.slice(0, MAX_TOPICS)
	);
	const moves = $derived(movers(markets).slice(0, 5));

	// Cover, one card per topic, markets, end
	const marketStep = $derived(changes.length + 1);
	const endStep = $derived(changes.length + 2);
	const card = $derived(step >= 1 && step < marketStep ? changes[step - 1] : null);
</script>

<div class="catchup">
	<header>
		<p class="brand">Situation Monitor</p>
		<p>{sample ? 'Sample data, ' : ''}{clock(now)}</p>
	</header>

	<main class:cover={step === 0 || step === endStep}>
		{#if step === 0}
			<h1>
				{since ? 'You were away' : 'The last'}
				{since && now - since > 24 * HOUR
					? 'over a day'
					: `${away} ${away === 1 ? 'hour' : 'hours'}`}.
			</h1>
			<ul class="agenda">
				{#each changes as { topic, change } (topic.id)}
					<li>
						<span>{topic.name}</span>
						<b>{change > 0 ? 'busier' : 'quieter'}</b>
					</li>
				{/each}
				{#if moves[0]}
					<li>
						<span>{moves[0].name}</span>
						<b>{formatChange(moves[0].changePercent)}</b>
					</li>
				{/if}
			</ul>
		{:else if card}
			<p class="big">{count(card.during)}</p>
			<h1>
				{card.topic.name}
				{card.topic.unit}, {card.change > 0 ? 'up' : 'down'} from {count(card.before)}
			</h1>
			<div class="chart">
				<HourBars values={card.topic.hourly} now={end} height={72} recent={bars} />
				<div class="left" style="left: {100 - (bars / 24) * 100}%">
					<span>{since ? 'You left' : clock(from)}</span>
				</div>
			</div>
			<ul class="latest">
				{#each card.titles as title (title)}
					<li>{title}</li>
				{/each}
			</ul>
		{:else if step === marketStep}
			<h1>Markets, biggest moves today</h1>
			<ul class="movers">
				{#each moves as item (item.symbol)}
					<li>
						<span>{item.name}<small>{formatPrice(item.price)}</small></span>
						<b>{formatChange(item.changePercent)}</b>
					</li>
				{/each}
			</ul>
		{:else}
			<h1>That's everything since {clock(from)}.</h1>
		{/if}
	</main>

	<footer>
		{#if step > 0}
			<button class="back" onclick={() => step--}>Back</button>
		{/if}
		{#if step < endStep}
			<button class="next" onclick={() => step++}>
				{step === 0
					? `Catch me up, ${endStep - 1} cards`
					: step === marketStep
						? 'Finish'
						: `Next, ${marketStep - step} left`}
			</button>
		{:else}
			<button class="next" onclick={() => (step = 0)}>Start again</button>
		{/if}
	</footer>
</div>

<style>
	.catchup {
		--ground: #ffd23f;
		--surface: #ffffff;
		--ink: #17150f;
		--ink-2: #5d5847;
		--rule: #ddd8c8;
		--bar: #17150f;
		--bar-quiet: #cfc8b1;

		display: flex;
		flex-direction: column;
		min-height: 100vh;
		box-sizing: border-box;
		background: var(--ground);
		color: var(--ink);
		font:
			400 17px/1.4 'Bricolage Grotesque',
			'Segoe UI',
			system-ui,
			sans-serif;
	}

	h1,
	p,
	ul {
		margin: 0;
		padding: 0;
	}

	ul {
		list-style: none;
	}

	header,
	main,
	footer {
		width: 100%;
		max-width: 560px;
		box-sizing: border-box;
		margin: 0 auto;
	}

	header {
		display: flex;
		justify-content: space-between;
		padding: 20px 24px;
		font-size: 15px;
	}

	.brand {
		font-weight: 700;
	}

	main {
		display: flex;
		flex: 1;
		flex-direction: column;
		padding: 28px 24px;
		background: var(--surface);
	}

	main.cover {
		background: none;
	}

	h1 {
		font-size: 30px;
		font-weight: 700;
		line-height: 1.1;
		letter-spacing: -0.02em;
		text-wrap: balance;
	}

	.cover h1 {
		font-size: 58px;
		font-weight: 800;
		line-height: 0.98;
		letter-spacing: -0.035em;
	}

	.big {
		font-size: 148px;
		font-weight: 800;
		line-height: 0.82;
		letter-spacing: -0.06em;
		padding-bottom: 20px;
	}

	.agenda {
		margin-top: auto;
		padding-top: 32px;
	}

	.agenda li,
	.movers li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 12px 0;
		border-top: 1px solid var(--ink);
		font-size: 18px;
	}

	.agenda b,
	.movers b {
		font-weight: 700;
	}

	.movers {
		margin-top: 28px;
	}

	.movers li {
		border-color: var(--rule);
	}

	.movers b {
		font-size: 26px;
	}

	small {
		display: block;
		color: var(--ink-2);
		font-size: 15px;
	}

	.chart {
		position: relative;
		margin-top: 60px;
	}

	.left {
		position: absolute;
		top: -26px;
		bottom: 0;
		border-left: 2px solid var(--ink);
	}

	.left span {
		position: absolute;
		top: -6px;
		right: 8px;
		color: var(--ink-2);
		font-size: 14px;
		white-space: nowrap;
	}

	.latest {
		margin-top: 28px;
	}

	.latest li {
		padding: 14px 0;
		border-top: 1px solid var(--rule);
		font-size: 19px;
		font-weight: 500;
		line-height: 1.3;
	}

	footer {
		display: flex;
		gap: 12px;
		padding: 16px 24px 28px;
	}

	button {
		min-height: 56px;
		padding: 0 20px;
		border: 2px solid var(--ink);
		border-radius: 28px;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	button:focus-visible {
		outline: 3px solid var(--ink);
		outline-offset: 3px;
	}

	.next {
		flex: 1;
		background: var(--ink);
		color: var(--surface);
	}
</style>
