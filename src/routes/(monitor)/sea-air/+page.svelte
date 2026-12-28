<!-- Ships through the world's chokepoints and military aircraft in the air. -->
<script lang="ts">
	import { base } from '$app/paths';
	import type { Route } from '$lib/archive/types';
	import { archive } from '$lib/monitor/archive.svelte';
	import { country } from '$lib/monitor/countries';
	import { ago, count } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import {
		compareTraffic,
		isFarBelow,
		MIN_SHIPS,
		trafficOf,
		type Traffic
	} from '$lib/monitor/signs';
	import BarList from '$lib/monitor/ui/BarList.svelte';
	import RouteChart from '$lib/monitor/ui/RouteChart.svelte';

	const FIRST = 12;
	const RECENT = 2 * 60 * 60 * 1000;

	let all = $state(false);

	/** The largest drop or rise of a route, from whichever comparison shows more */
	const swingOf = (t: Traffic) =>
		Math.abs(t.yearSwing ?? 0) > Math.abs(t.swing) ? t.yearSwing! : t.swing;
	const routes = $derived(
		(archive.signals?.shipping ?? [])
			.filter((r) => r.ships.length > 7)
			.map((route) => ({ route, traffic: trafficOf(route) }))
			.filter(({ route, traffic }) => Math.max(traffic.usual, route.yearAgo ?? 0) >= MIN_SHIPS)
			.sort(
				(a, b) =>
					Number(b.route.disruption !== null) - Number(a.route.disruption !== null) ||
					Math.abs(swingOf(b.traffic)) - Math.abs(swingOf(a.traffic))
			)
	);
	const until = $derived(routes[0]?.route.until);
	const day = (text: string) =>
		new Date(text).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
	const since = (r: Route) =>
		new Date(r.disruption!.since).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
	const ships = (n: number) => n.toFixed(n < 10 ? 1 : 0);

	const aircraft = $derived(
		[...(archive.signals?.aircraft ?? [])].sort((a, b) => b.track.at(-1)![0] - a.track.at(-1)![0])
	);
	const up = $derived(aircraft.filter((a) => live.now - a.track.at(-1)![0] < RECENT));
	function tally(list: string[]) {
		const counts = new Map<string, number>();
		for (const name of list) counts.set(name, (counts.get(name) ?? 0) + 1);
		return [...counts]
			.map(([name, value]) => ({ key: name, name, value }))
			.sort((a, b) => b.value - a.value);
	}
	const roles = $derived(tally(aircraft.map((a) => a.role)));
	const owners = $derived(
		tally(aircraft.map((a) => country(a.code)?.name ?? 'Unknown or NATO')).slice(0, 10)
	);
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Sea and air</h1>
			<p>
				Ships through the narrow routes that world trade depends on, and military aircraft in the
				air. Trouble often shows here before it is explained in the news.
			</p>
		</div>
		<a class="button" href="{base}/map">See them on the map</a>
	</div>

	<section aria-label="Shipping routes">
		<h2>Shipping routes</h2>
		{#if routes.length > 0}
			<p class="facts">
				Ships a day, averaged over a week. The dashed line is the same time last year. Counted by
				the IMF up to {day(until!)}; it runs about a week behind.
			</p>
			<ul class="routes">
				{#each routes.slice(0, all ? undefined : FIRST) as { route, traffic } (route.id)}
					<li>
						<h3>{route.name}</h3>
						<p class="now">
							<b>{ships(traffic.week)}</b> a day
						</p>
						<RouteChart {route} />
						<p class="compare" class:low={isFarBelow(traffic)}>{compareTraffic(traffic)}</p>
						{#if route.disruption}
							<p class="disruption">Disrupted since {since(route)}. {route.disruption.text}.</p>
						{/if}
					</li>
				{/each}
			</ul>
			{#if routes.length > FIRST && !all}
				<button class="button more" onclick={() => (all = true)}>Show all {routes.length}</button>
			{/if}
		{:else}
			<p class="empty">
				{archive.state === 'waiting' ? 'Loading…' : 'Ship counts are not available right now.'}
			</p>
		{/if}
	</section>

	<section aria-label="Military aircraft">
		<h2>Military aircraft</h2>
		{#if aircraft.length > 0}
			<p class="facts">
				{count(aircraft.length)} seen in the last 12 hours, {count(up.length)} of them in the last two.
				Volunteers with radio receivers pick up what aircraft broadcast. Many military flights switch
				it off, and receivers are rare outside Europe and North America, so this is a sample.
			</p>
			<div class="air">
				<div>
					<h3>By country</h3>
					<BarList rows={owners} label="Military aircraft by country" />
				</div>
				<div>
					<h3>By job</h3>
					<BarList rows={roles} label="Military aircraft by job" />
				</div>
				<div>
					<h3>Last seen</h3>
					<ul class="last">
						{#each aircraft.slice(0, 14) as a (a.id)}
							<li>
								<a
									href="https://globe.adsb.lol/?icao={a.id}"
									target="_blank"
									rel="noopener noreferrer">{a.call || a.type}</a
								>
								<span>{a.type}{a.code ? `, ${country(a.code)?.name}` : ''}</span>
								<span class="when">{ago(a.track.at(-1)![0])}</span>
							</li>
						{/each}
					</ul>
				</div>
			</div>
		{:else}
			<p class="empty">
				{archive.state === 'waiting' ? 'Loading…' : 'No aircraft data right now.'}
			</p>
		{/if}
	</section>
</div>

<style>
	section + section {
		margin-top: 52px;
	}

	h2 {
		font-size: 19px;
	}

	h3 {
		font-size: 15px;
	}

	.facts {
		margin: 4px 0 20px;
		max-width: 80ch;
		color: var(--ink-2);
	}

	.routes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 36px 40px;
	}

	.now b {
		color: var(--ink);
		font-size: 24px;
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	.now,
	.compare,
	.disruption {
		color: var(--ink-2);
	}

	.compare,
	.disruption {
		margin-top: 6px;
		font-size: 13px;
	}

	.compare.low {
		color: var(--signal);
	}

	.disruption {
		color: #ffd76b;
	}

	.more {
		margin-top: 28px;
	}

	.air {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 32px 56px;
	}

	.last li {
		display: flex;
		gap: 10px;
		padding: 7px 0;
		border-bottom: 1px solid var(--line);
	}

	.last a {
		font-weight: 500;
	}

	.last span {
		overflow: hidden;
		color: var(--ink-2);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.last .when {
		flex: none;
		margin-left: auto;
		color: var(--ink-3);
	}
</style>
