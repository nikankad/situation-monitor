<!--
	Design B: Console. One screen, map in the middle.
	Answers "where is it happening?" Choosing a place or an hour filters everything else.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { geoNaturalEarth1, geoPath, scaleSqrt, type GeoPermissibleObjects } from 'd3';
	import { feature } from 'topojson-client';
	import type { Topology } from 'topojson-specification';
	import MarketTable from './MarketTable.svelte';
	import OddsList from './OddsList.svelte';
	import {
		ago,
		clock,
		contractTitle,
		formatMillions,
		hasPublishTime,
		groupStories,
		hourBin,
		hourLabel,
		hourlyCounts,
		lastDay,
		placesFrom
	} from '$lib/monitor/derive';
	import type { DesignProps } from '$lib/monitor/types';

	let {
		news: allNews,
		markets,
		predictions,
		contracts,
		now,
		sample = false
	}: DesignProps = $props();

	const news = $derived(lastDay(allNews, now));

	const LAND_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json';
	const TABS = ['Markets', 'Odds', 'Contracts'] as const;

	// Corners and edges of the area to show; leaves out Antarctica and the high Arctic
	const FRAME: GeoPermissibleObjects = {
		type: 'MultiPoint',
		coordinates: [
			[-165, 0],
			[178, 0],
			[10, 76],
			[10, -52]
		]
	};

	let width = $state(1100);
	let height = $state(530);
	let land = $state.raw<GeoPermissibleObjects | null>(null);
	let tab = $state<(typeof TABS)[number]>('Markets');

	const projection = $derived.by(() => {
		const fitted = geoNaturalEarth1().fitExtent(
			[
				[8, 16],
				[Math.max(9, width - 8), Math.max(17, height - 40)]
			],
			FRAME
		);
		const south = fitted([0, -57])?.[1] ?? height;
		return fitted.clipExtent([
			[0, 0],
			[width, south]
		]);
	});
	const landPath = $derived(land ? (geoPath(projection)(land) ?? '') : '');

	let mapFailed = $state(false);
	let placeId = $state<string | null>(null);
	let hour = $state<number | null>(null);

	onMount(async () => {
		try {
			const topology: Topology = await (await fetch(LAND_URL)).json();
			land = feature(topology, topology.objects.land) as GeoPermissibleObjects;
		} catch {
			mapFailed = true;
		}
	});

	const inTime = $derived(
		hour === null
			? news
			: news.filter((i) => hasPublishTime(i) && hourBin(i.timestamp, now) === hour)
	);
	const places = $derived(placesFrom(inTime));
	const place = $derived(places.find((p) => p.id === placeId) ?? null);
	const scoped = $derived(placeId === null ? inTime : (place?.items ?? []));
	// Newest first, like a feed
	const stories = $derived(groupStories(scoped, now).sort((a, b) => b.lastSeen - a.lastSeen));

	// The timeline follows the chosen place but never the chosen hour
	const timelineNews = $derived(
		(placeId === null
			? news
			: (placesFrom(news).find((p) => p.id === placeId)?.items ?? [])
		).filter(hasPublishTime)
	);
	const totals = $derived(hourlyCounts(timelineNews, now));
	const alerts = $derived(
		hourlyCounts(
			timelineNews.filter((i) => i.isAlert),
			now
		)
	);
	const totalMax = $derived(Math.max(1, ...totals));

	const radius = $derived(
		scaleSqrt([0, Math.max(1, ...places.map((p) => p.items.length))], [0, width < 600 ? 14 : 26])
	);

	interface Box {
		x0: number;
		x1: number;
		y0: number;
		y1: number;
	}

	const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

	/** Place each label right, left, below or above its circle, taking the first free spot. The last two spots
	 *  sit further out, for a small circle inside a larger one. */
	const markers = $derived.by(() => {
		const circles = places.map((p) => {
			const [x, y] = projection([p.lon, p.lat]) ?? [0, 0];
			return { ...p, x, y, r: radius(p.items.length) };
		});
		const taken: Array<Box & { id: string }> = circles.map(({ id, x, y, r }) => ({
			id,
			x0: x - r,
			x1: x + r,
			y0: y - r,
			y1: y + r
		}));
		return circles.map((c) => {
			const label = `${c.name} ${c.items.length}`;
			const w = label.length * 7.5;
			const spots = [
				{ x: c.x + c.r + 6, y: c.y - 8 },
				{ x: c.x - c.r - 6 - w, y: c.y - 8 },
				{ x: c.x - w / 2, y: c.y + c.r + 3 },
				{ x: c.x - w / 2, y: c.y - c.r - 19 },
				{ x: c.x - w + c.r, y: c.y + c.r + 14 },
				{ x: c.x - w + c.r, y: c.y - c.r - 30 }
			].map((s) => ({ id: c.id, x0: s.x, x1: s.x + w, y0: s.y, y1: s.y + 16 }));
			const spot = spots.find(
				(s) => s.x0 > 0 && s.x1 < width && !taken.some((t) => t.id !== c.id && overlaps(s, t))
			);
			// A crowded place goes unlabelled; its name is in the list and on hover
			if (!spot) return { ...c, label: null, labelX: 0, labelY: 0 };
			taken.push(spot);
			return { ...c, label, labelX: spot.x0, labelY: spot.y0 + 13 };
		});
	});

	function choosePlace(id: string) {
		placeId = placeId === id ? null : id;
	}

	const scopeLabel = $derived(
		[
			place?.name ?? (placeId ? 'Selected place' : 'All places'),
			hour !== null && hourLabel(hour, now)
		]
			.filter(Boolean)
			.join(', ')
	);
</script>

<div class="console">
	<header>
		<h1>Situation Monitor</h1>
		<p class="scope">
			{scopeLabel}
			{#if placeId !== null || hour !== null}
				<button
					onclick={() => {
						placeId = null;
						hour = null;
					}}>Clear filters</button
				>
			{/if}
		</p>
		<p class="stamp">{sample ? 'Sample data, ' : ''}{clock(now)}</p>
	</header>

	<section class="queue" aria-label="Stories">
		<h2>{stories.length} stories, {scoped.length} headlines</h2>
		<ol>
			{#each stories.slice(0, 30) as story (story.id)}
				<li>
					<a href={story.items[0].link}>{story.title}</a>
					<p>
						{#if story.isAlert}<span class="alert">Alert</span>{/if}
						<span>{story.sources.length} {story.sources.length === 1 ? 'outlet' : 'outlets'}</span>
						<span>{ago(story.lastSeen)}</span>
					</p>
				</li>
			{/each}
		</ol>
	</section>

	<section class="map" aria-label="Map" bind:clientWidth={width} bind:clientHeight={height}>
		<svg {width} {height}>
			<path class="land" d={landPath} />
			{#each markers as m (m.id)}
				<g
					class="marker"
					class:selected={m.id === placeId}
					class:muted={placeId !== null && m.id !== placeId}
					role="button"
					tabindex="0"
					aria-label="{m.name}: {m.items.length} headlines, {m.alerts} alerts"
					onclick={() => choosePlace(m.id)}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							choosePlace(m.id);
						}
					}}
				>
					<circle class="hit" cx={m.x} cy={m.y} r={Math.max(16, m.r)} />
					<circle class="all" cx={m.x} cy={m.y} r={m.r} />
					<circle class="alerts" cx={m.x} cy={m.y} r={radius(m.alerts)} />
					{#if m.label}<text x={m.labelX} y={m.labelY}>{m.label}</text>{/if}
					<title>{m.name} {m.items.length}</title>
				</g>
			{/each}
		</svg>
		{#if mapFailed}
			<p class="notice">The map outline didn't load. Markers and lists still work.</p>
		{/if}
		<p class="legend">
			<span><i class="key all"></i>All headlines</span>
			<span><i class="key alerts"></i>Alerts</span>
			<span>Circle area shows the count</span>
		</p>
	</section>

	<section class="places" aria-label="Places">
		<h2>Places</h2>
		<ul>
			{#each places.slice(0, 7) as p (p.id)}
				<li>
					<button aria-pressed={p.id === placeId} onclick={() => choosePlace(p.id)}>
						<span>{p.name}</span>
						<span class="track">
							<span
								class="fill"
								style="width: {(p.items.length / Math.max(1, places[0].items.length)) * 100}%"
							></span>
						</span>
						<b>{p.items.length}</b>
					</button>
				</li>
			{/each}
		</ul>
	</section>

	<section class="money" aria-label="Markets, odds and contracts">
		<div class="tabs" role="group" aria-label="Show">
			{#each TABS as name (name)}
				<button aria-pressed={tab === name} onclick={() => (tab = name)}>{name}</button>
			{/each}
		</div>
		{#if tab === 'Markets'}
			<MarketTable markets={markets.slice(0, 5)} />
		{:else if tab === 'Odds'}
			<OddsList predictions={predictions.slice(0, 4)} />
		{:else}
			<ul class="contracts">
				{#each contracts.slice(0, 4) as contract (contract.id)}
					<li>
						<a href={contract.url}>{contractTitle(contract.description)}</a>
						<p>{formatMillions(contract.amount)}, {contract.vendor}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="timeline" aria-label="Headlines per hour">
		<h2>Headlines per hour<span>Select an hour to filter</span></h2>
		<div class="hours">
			{#each totals as total, i (i)}
				<button
					aria-pressed={hour === i}
					aria-label="{hourLabel(i, now)}: {total} headlines, {alerts[i]} alerts"
					title="{hourLabel(i, now)}: {total} headlines, {alerts[i]} alerts"
					onclick={() => (hour = hour === i ? null : i)}
				>
					<span class="stack">
						<span class="col all" style="height: {((total - alerts[i]) / totalMax) * 100}%"></span>
						<span class="col alerts" style="height: {(alerts[i] / totalMax) * 100}%"></span>
					</span>
					<span class="tick">{i % 3 === 2 ? hourLabel(i, now) : ''}</span>
				</button>
			{/each}
		</div>
	</section>
</div>

<style>
	.console {
		--surface: #0f161d;
		--panel: #151e27;
		--ink: #e8eef4;
		--ink-2: #9dacba;
		--rule: #263440;
		--track: #263440;
		--bar: #4f95dc;
		--orange: #e87a2c;
		--up: #6fc48b;
		--down: #f28b7d;

		color-scheme: dark;
		scrollbar-color: #3a4b5a transparent;
		scrollbar-width: thin;
		display: grid;
		grid-template:
			'header header header header' 56px
			'queue map map map' minmax(0, 1fr)
			'queue timeline places money' 300px / 340px minmax(0, 1.25fr) minmax(0, 0.8fr) minmax(0, 1fr);
		height: 100vh;
		min-height: 720px;
		background: var(--surface);
		color: var(--ink);
		font:
			400 15px/1.4 'IBM Plex Sans',
			'Segoe UI',
			system-ui,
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

	:is(button, a, .marker):focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 1px;
	}

	header {
		grid-area: header;
		display: flex;
		align-items: center;
		gap: 24px;
		padding: 0 20px;
		border-bottom: 1px solid var(--rule);
	}

	h1 {
		font-size: 17px;
		font-weight: 600;
	}

	.scope {
		flex: 1;
		color: var(--ink-2);
	}

	.scope button {
		min-height: 44px;
		padding: 0 10px;
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.stamp {
		color: var(--ink-2);
		font-size: 14px;
	}

	h2 {
		font-size: 14px;
		font-weight: 600;
	}

	.queue {
		grid-area: queue;
		overflow-y: auto;
		border-right: 1px solid var(--rule);
		background: var(--panel);
	}

	.queue h2 {
		position: sticky;
		top: 0;
		padding: 14px 20px 10px;
		background: var(--panel);
	}

	.queue li {
		padding: 11px 20px;
		border-top: 1px solid var(--rule);
		line-height: 1.35;
	}

	.queue p {
		display: flex;
		gap: 12px;
		margin-top: 4px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.alert {
		color: #f5a062;
		font-weight: 600;
	}

	.map {
		grid-area: map;
		position: relative;
		min-height: 0;
		overflow: hidden;
	}

	.map svg {
		display: block;
		width: 100%;
		height: 100%;
	}

	.land {
		fill: #22303c;
	}

	.marker {
		cursor: pointer;
	}

	.marker.muted {
		opacity: 0.4;
	}

	.hit {
		fill: transparent;
	}

	.marker .all {
		fill: var(--bar);
		fill-opacity: 0.45;
		stroke: var(--bar);
	}

	.marker .alerts {
		fill: var(--orange);
	}

	.marker.selected .all {
		stroke: var(--ink);
		stroke-width: 2;
	}

	.marker text {
		fill: var(--ink);
		stroke: var(--surface);
		stroke-width: 3px;
		paint-order: stroke;
		font-size: 13px;
		font-weight: 500;
	}

	.legend,
	.notice {
		position: absolute;
		left: 20px;
		color: var(--ink-2);
		font-size: 13px;
	}

	.legend {
		bottom: 14px;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 18px;
	}

	.notice {
		top: 14px;
	}

	.key {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 7px;
		border-radius: 50%;
	}

	.key.all,
	.col.all {
		background: var(--bar);
	}

	.key.alerts,
	.col.alerts {
		background: var(--orange);
	}

	.places,
	.money,
	.timeline {
		min-width: 0;
		overflow-y: auto;
		padding: 14px 20px;
		border-top: 1px solid var(--rule);
	}

	.places,
	.money {
		border-left: 1px solid var(--rule);
	}

	.places {
		grid-area: places;
	}

	.places h2 {
		margin-bottom: 6px;
	}

	.money {
		grid-area: money;
		padding-top: 2px;
	}

	.tabs {
		display: flex;
		margin: 0 0 6px -10px;
	}

	.tabs button {
		min-height: 44px;
		padding: 0 10px;
		color: var(--ink-2);
		font-size: 14px;
	}

	.tabs button[aria-pressed='true'] {
		color: var(--ink);
		font-weight: 600;
		box-shadow: inset 0 -2px var(--bar);
	}

	.contracts {
		display: grid;
		gap: 12px;
		font-size: 14px;
	}

	.contracts p {
		color: var(--ink-2);
	}

	.places button {
		display: grid;
		grid-template-columns: 104px 1fr 24px;
		align-items: center;
		gap: 10px;
		width: 100%;
		min-height: 34px;
		padding: 0;
		text-align: left;
		font-size: 14px;
	}

	.places button[aria-pressed='true'] {
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.track {
		height: 6px;
		border-radius: 3px;
		background: var(--track);
		overflow: hidden;
	}

	.fill {
		display: block;
		height: 100%;
		background: var(--bar);
	}

	.places b {
		text-align: right;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	.timeline {
		grid-area: timeline;
		display: flex;
		flex-direction: column;
	}

	.timeline h2 span {
		margin-left: 14px;
		color: var(--ink-2);
		font-size: 13px;
		font-weight: 400;
	}

	.hours {
		display: flex;
		flex: 1;
		min-height: 0;
		margin-top: 8px;
	}

	.hours button {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		padding: 0 1px;
	}

	.hours button:hover .stack,
	.hours button[aria-pressed='true'] .stack {
		background: var(--rule);
	}

	.stack {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: flex-end;
		align-items: center;
		gap: 2px;
		min-height: 0;
		border-bottom: 1px solid var(--rule);
	}

	.col {
		width: 100%;
		max-width: 12px;
	}

	.col.all {
		border-radius: 3px 3px 0 0;
	}

	.tick {
		height: 20px;
		align-self: center;
		padding-top: 3px;
		color: var(--ink-2);
		font-size: 12px;
		white-space: nowrap;
	}

	@media (max-width: 1100px) {
		.console {
			grid-template:
				'header' auto
				'map' min(56vw, 480px)
				'timeline' 200px
				'places' auto
				'queue' auto
				'money' auto / minmax(0, 1fr);
			height: auto;
		}

		header {
			flex-wrap: wrap;
			gap: 0 20px;
			padding: 12px 20px;
		}

		.queue,
		.places,
		.money {
			border: 0;
			border-top: 1px solid var(--rule);
		}
	}

	@media (max-width: 600px) {
		.marker text {
			font-size: 11px;
		}

		.scope {
			order: 1;
			flex: 1 0 100%;
		}

		.stamp {
			margin-left: auto;
		}

		.tick {
			font-size: 0;
		}

		.hours button:nth-child(6n) .tick {
			font-size: 12px;
		}
	}
</style>
