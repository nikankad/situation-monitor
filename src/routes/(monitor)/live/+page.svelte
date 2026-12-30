<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { COUNTRIES, country } from '$lib/monitor/countries';
	import { ago } from '$lib/monitor/derive';
	import { KINDS, SERIOUS, type Kind } from '$lib/monitor/events';
	import { live } from '$lib/monitor/live.svelte';
	import BarList from '$lib/monitor/ui/BarList.svelte';
	import LiveFeed from '$lib/monitor/ui/LiveFeed.svelte';
	import { tagsFor } from '$lib/monitor/tags';
	import { myTopics } from '$lib/monitor/topics.svelte';
	import { world } from '$lib/monitor/world.svelte';
	import type { StoryItem } from '$lib/monitor/types';

	const MINUTE = 60 * 1000;
	const STEP = 10 * MINUTE;
	const STEPS = 24;
	const REGIONS = [...new Set(COUNTRIES.map((c) => c.region))].sort();

	let paused = $state(false);
	let everything = $state(false);
	let kind = $state<Kind | null>(null);
	let region = $state('');
	let words = $state('');

	const pool = $derived(everything && !world.focused ? live.news : world.feed);
	const query = $derived(words.trim().toLowerCase());
	const filtered = $derived(kind !== null || region !== '' || query !== '');
	const items = $derived(
		pool.filter((i) => {
			const tags = tagsFor(i.title);
			return (
				(!kind || tags.kinds.includes(kind)) &&
				(!region || tags.countries.some((c) => country(c)?.region === region)) &&
				(!query || `${i.source} ${i.title}`.toLowerCase().includes(query))
			);
		})
	);

	/** Headlines in each ten minutes of the last four hours, oldest first. */
	const rate = $derived.by(() => {
		const all = new Array<number>(STEPS).fill(0);
		const serious = new Array<number>(STEPS).fill(0);
		for (const i of items) {
			const step = STEPS - 1 - Math.floor((live.now - i.timestamp) / STEP);
			if (step < 0 || step >= STEPS) continue;
			all[step]++;
			if (tagsFor(i.title).kinds.some((k) => SERIOUS.has(k))) serious[step]++;
		}
		return { all, serious, max: Math.max(1, ...all) };
	});

	const lastHour = $derived(items.filter((i) => live.now - i.timestamp < 60 * MINUTE));
	function tally(list: StoryItem[], keys: (i: StoryItem) => string[]) {
		const counts = new Map<string, { value: number; part: number }>();
		for (const i of list) {
			const serious = tagsFor(i.title).kinds.some((k) => SERIOUS.has(k));
			for (const key of keys(i)) {
				const c = counts.get(key) ?? { value: 0, part: 0 };
				c.value++;
				if (serious) c.part++;
				counts.set(key, c);
			}
		}
		return [...counts].sort((a, b) => b[1].value - a[1].value).slice(0, 8);
	}
	const places = $derived(
		tally(lastHour, (i) => tagsFor(i.title).countries).map(([key, c]) => ({
			key,
			name: country(key)?.name ?? key,
			...c
		}))
	);
	const outlets = $derived(
		tally(lastHour, (i) => [i.source]).map(([key, c]) => ({ key, name: key, value: c.value }))
	);

	const status = $derived(
		live.stream === 'live'
			? 'Connected. Headlines appear as outlets post them.'
			: live.stream === 'connecting'
				? 'Connecting to the live stream…'
				: 'The live stream is not answering. Feeds are still checked every five minutes.'
	);
	const open = (code: string) => void goto(`${base}/?country=${code}`);
	const clear = () => {
		kind = null;
		region = '';
		words = '';
	};
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Live</h1>
			<p>
				{status}
				{#if items[0]}Latest {ago(items[0].timestamp)}.{/if}
			</p>
		</div>
		<button class="button" aria-pressed={paused} onclick={() => (paused = !paused)}>
			{paused ? 'Resume' : 'Pause'}
		</button>
	</div>

	<div class="columns">
		<section aria-label="Headlines">
			<div class="filters">
				<input
					class="field"
					type="search"
					placeholder="Filter by word or outlet"
					aria-label="Filter by word or outlet"
					bind:value={words}
				/>
				<select class="field" aria-label="Region" bind:value={region}>
					<option value="">All regions</option>
					{#each REGIONS as r (r)}<option>{r}</option>{/each}
				</select>
				<select class="field" aria-label="Kind of event" bind:value={kind}>
					<option value={null}>All kinds</option>
					{#each Object.entries(KINDS) as [key, name] (key)}<option value={key}>{name}</option
						>{/each}
				</select>
				{#if !world.focused}
					<label><input type="checkbox" bind:checked={everything} />Include other news</label>
				{/if}
				{#if filtered}<button class="clear" onclick={clear}>Clear filters</button>{/if}
			</div>
			{#if items.length > 0}
				<!-- A new list for new filters, so nothing counts as "waiting" just because it now matches -->
				{#key `${kind}|${region}|${query}|${everything}|${myTopics.focusKey}`}
					<LiveFeed {items} bind:paused oncountry={open} />
				{/key}
			{:else}
				<p class="empty">
					{filtered || (world.focused && live.ready)
						? 'No headline matches yet. New ones will show up here.'
						: live.ready
							? 'No headlines arrived. The page keeps trying.'
							: 'Loading headlines…'}
				</p>
			{/if}
		</section>

		<aside>
			<section aria-label="Pace">
				<h2>Headlines every 10 minutes</h2>
				<div
					class="rate"
					role="img"
					aria-label="{items.filter((i) => live.now - i.timestamp < STEP * STEPS)
						.length} headlines in the last 4 hours"
				>
					{#each rate.all as n, i (i)}
						<span title="{n} headlines, {(STEPS - i) * 10} minutes ago">
							<i style="height: {((n - rate.serious[i]) / rate.max) * 100}%"></i>
							<i class="serious" style="height: {(rate.serious[i] / rate.max) * 100}%"></i>
						</span>
					{/each}
				</div>
				<p class="ticks"><span>4 hours ago</span><span>2 hours</span><span>now</span></p>
				<p class="key">
					<span><i class="serious"></i>Conflict, unrest or nuclear</span>
					<span><i></i>Other</span>
				</p>
			</section>
			<section aria-label="Countries in the last hour">
				<h2>Named most in the last hour</h2>
				{#if places.length > 0}
					<BarList rows={places} label="Countries by headlines" onpick={open} />
				{:else}
					<p class="empty">No country named in the last hour.</p>
				{/if}
			</section>
			<section aria-label="Outlets in the last hour">
				<h2>Posting most in the last hour</h2>
				{#if outlets.length > 0}
					<BarList rows={outlets} label="Outlets by headlines" onpick={(name) => (words = name)} />
				{:else}
					<p class="empty">No outlet posted in the last hour.</p>
				{/if}
			</section>
		</aside>
	</div>
</div>

<style>
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 340px;
		gap: 56px;
		align-items: start;
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		padding-bottom: 14px;
	}

	.filters input[type='search'] {
		flex: 1 1 200px;
	}

	label {
		display: flex;
		align-items: center;
		gap: 7px;
		color: var(--ink-2);
	}

	label input {
		width: 16px;
		height: 16px;
		margin: 0;
		accent-color: var(--accent);
	}

	.clear {
		color: var(--accent);
	}

	aside {
		position: sticky;
		top: calc(var(--top) + 24px);
		display: grid;
		gap: 32px;
	}

	aside h2 {
		margin-bottom: 8px;
	}

	.rate {
		display: grid;
		grid-template-columns: repeat(24, 1fr);
		gap: 2px;
		height: 80px;
		border-bottom: 1px solid var(--line-2);
	}

	.rate span {
		display: flex;
		flex-direction: column;
		justify-content: end;
		gap: 1px;
	}

	.rate i {
		background: var(--news-3);
		transition: height 0.4s;
	}

	.rate .serious,
	.key .serious {
		background: var(--signal);
	}

	.ticks {
		display: flex;
		justify-content: space-between;
		margin-top: 4px;
		color: var(--ink-3);
		font-size: 12px;
	}

	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		margin-top: 8px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.key i {
		display: inline-block;
		width: 9px;
		height: 9px;
		margin-right: 6px;
		border-radius: 2px;
		background: var(--news-3);
	}

	@media (max-width: 1000px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
			gap: 32px;
		}

		/* The pace fits above the headlines; the rankings would push them off the screen */
		aside {
			position: static;
			order: -1;
		}

		aside section:not(:first-child) {
			display: none;
		}
	}
</style>
