<!--
	Design E: Catch-up. One thing at a time, made for a phone.
	Answers "what did I miss?" Compares the time you were away with the same stretch before it.
	To adopt it, save the time of each visit in localStorage and pass it as `since`.
-->
<script lang="ts">
	import HourBars from './HourBars.svelte';
	import { clock, formatChange, formatPrice, topicRows } from './derive';
	import type { DesignProps } from './types';

	interface Props extends DesignProps {
		/** When the reader last looked, in ms. */
		since: number;
	}

	let { news, markets, now, since, sample = false }: Props = $props();

	const HOUR = 60 * 60 * 1000;
	const MAX_TOPICS = 5;

	let step = $state(0);

	const away = $derived(Math.max(1, Math.round((now - since) / HOUR)));

	const changes = $derived(
		topicRows(news, now)
			.map((topic) => {
				const during = topic.items.filter((i) => i.timestamp >= since);
				const before = topic.items.filter(
					(i) => i.timestamp < since && i.timestamp >= since - (now - since)
				);
				return { topic, during, before: before.length, change: during.length - before.length };
			})
			.filter((c) => c.during.length > 0 && c.change !== 0)
			.sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
			.slice(0, MAX_TOPICS)
	);
	const movers = $derived(
		[...markets].sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent)).slice(0, 5)
	);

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
			<h1>You were away {away} {away === 1 ? 'hour' : 'hours'}.</h1>
			<ul class="agenda">
				{#each changes as { topic, change } (topic.id)}
					<li>
						<span>{topic.name}</span>
						<b>{change > 0 ? 'busier' : 'quieter'}</b>
					</li>
				{/each}
				{#if movers[0]}
					<li>
						<span>{movers[0].name}</span>
						<b>{formatChange(movers[0].changePercent)}</b>
					</li>
				{/if}
			</ul>
		{:else if card}
			<p class="big">{card.during.length}</p>
			<h1>
				{card.topic.name} headlines, {card.change > 0 ? 'up' : 'down'} from {card.before}
			</h1>
			<div class="chart">
				<HourBars values={card.topic.hourly} {now} height={72} recent={away} />
				<div class="left" style="left: {100 - (away / 24) * 100}%"><span>You left</span></div>
			</div>
			<ul class="latest">
				{#each [...new Set(card.during.map((i) => i.title))].slice(0, 2) as title (title)}
					<li>{title}</li>
				{/each}
			</ul>
		{:else if step === marketStep}
			<h1>Markets, biggest moves today</h1>
			<ul class="movers">
				{#each movers as item (item.symbol)}
					<li>
						<span>{item.name}<small>{formatPrice(item.price)}</small></span>
						<b>{formatChange(item.changePercent)}</b>
					</li>
				{/each}
			</ul>
		{:else}
			<h1>That's everything since {clock(since)}.</h1>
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
