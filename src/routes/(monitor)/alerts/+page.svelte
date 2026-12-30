<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { onMount } from 'svelte';
	import { country, findCountries } from '$lib/monitor/countries';
	import { archive } from '$lib/monitor/archive.svelte';
	import { ago } from '$lib/monitor/derive';
	import { nameOf } from '$lib/monitor/situations';
	import { US_ADVICE } from '$lib/monitor/signs';
	import { live } from '$lib/monitor/live.svelte';
	import { fetchExploited, type Exploited } from '$lib/monitor/signals';
	import QuakeChart from '$lib/monitor/ui/QuakeChart.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const disasters = $derived(world.disasters.filter((d) => world.relevant(d.title, d.countries)));
	const alerts = $derived(disasters.filter((d) => d.alert !== 'Green'));
	const minor = $derived(disasters.length - alerts.length);
	const outbreaks = $derived(
		world.outbreaks.filter((o) => world.relevant(`${o.disease} ${o.where}`, o.countries))
	);
	const quakes = $derived(
		world.quakes.filter((q) => world.relevant(q.place, findCountries(q.place)))
	);
	const strongest = $derived([...quakes].sort((a, b) => b.magnitude - a.magnitude).slice(0, 6));

	const sanctions = $derived(
		(archive.signals?.sanctions ?? [])
			.filter((s) => world.relevant(s.title, s.countries))
			.slice(0, 10)
	);
	/** Up to five, with those the reader asked about first */
	const mentioned = (codes: string[]) =>
		[...codes]
			.sort((a, b) => Number(world.focusPlaces.includes(b)) - Number(world.focusPlaces.includes(a)))
			.slice(0, 5);
	const ACTIONS = {
		added: 'Names added',
		removed: 'Names removed',
		updated: 'Entries updated',
		rule: 'Rule'
	};
	const advice = $derived(
		Object.entries(archive.signals?.advice ?? {})
			.filter(([code]) => country(code) && world.relevant('', [code]))
			.sort((a, b) => b[1].updated - a[1].updated)
	);
	const avoid = $derived(
		advice
			.filter(([, a]) => a.level === 4)
			.map(([code]) => ({ code, name: country(code)!.name }))
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	const outages = $derived(
		archive.signals?.outages?.filter((o) => world.relevant(`${o.scope} ${o.cause}`, o.countries))
	);

	// Two megabytes, so only for readers who open this page
	let exploited = $state.raw<Exploited[] | null>(null);
	const flaws = $derived(
		exploited?.filter((v) => world.relevant(`${v.product} ${v.what}`, [])) ?? []
	);
	let failed = $state(false);
	onMount(() => {
		fetchExploited()
			.then((found) => (exploited = found))
			.catch(() => (failed = true));
	});

	const day = (time: number) =>
		new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Alerts</h1>
			<p>
				Disasters, disease, sanctions, travel warnings and software under attack, from the bodies
				that track them.
			</p>
		</div>
	</div>

	<div class="columns">
		<div>
			<section aria-label="Disaster alerts">
				<h2>Disaster alerts</h2>
				<ul>
					{#each alerts as d (d.id)}
						<li>
							<a href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a>
							<p class="meta">
								<span class={d.alert.toLowerCase()}>{d.alert} alert</span>
								<span>{d.detail}</span>
								<span>started {ago(d.from)}</span>
							</p>
						</li>
					{:else}
						<li class="empty">
							{world.disasters.length > 0
								? 'No orange or red alerts right now.'
								: 'Waiting for GDACS, the UN and EU alert system.'}
						</li>
					{/each}
				</ul>
				{#if minor > 0}
					<p class="note">
						{minor} more events are at green, the lowest level.
						<a href="https://www.gdacs.org" target="_blank" rel="noopener noreferrer"
							>See them on GDACS</a
						>
					</p>
				{/if}
			</section>

			<section aria-label="Disease outbreaks">
				<h2>Disease outbreaks</h2>
				<ul>
					{#each outbreaks.slice(0, 12) as o (o.id)}
						<li>
							<a href={o.url} target="_blank" rel="noopener noreferrer">{o.disease}</a>
							<p class="meta">
								{#each o.countries as code (code)}
									<button onclick={() => void goto(`${base}/?country=${code}`)}
										>{country(code)?.name}</button
									>
								{:else}
									{#if o.where}<span>{o.where}</span>{/if}
								{/each}
								<span>WHO notice, {day(o.time)}</span>
							</p>
						</li>
					{:else}
						<li class="empty">
							{world.outbreaks.length > 0
								? `No recent notice about ${world.focusName}.`
								: 'Waiting for the World Health Organization.'}
						</li>
					{/each}
				</ul>
			</section>

			{#if sanctions.length > 0}
				<section aria-label="US sanctions">
					<h2>US sanctions</h2>
					<ul>
						{#each sanctions as s (s.id)}
							<li>
								<a href={s.link} target="_blank" rel="noopener noreferrer"
									>{s.action === 'rule'
										? s.title
										: ACTIONS[s.action]}{#if s.countries.length > 0 && s.action !== 'rule'}. The
										notice mentions {nameOf(mentioned(s.countries), true)}{/if}</a
								>
								<p class="meta"><span>{day(s.time)}</span><span>US Treasury notice</span></p>
							</li>
						{/each}
					</ul>
					<p class="note">
						A country named in a notice is not always its target. It can be where a person was born
						or a company is based.
					</p>
				</section>
			{/if}
		</div>
		<div>
			{#if outages}
				<section aria-label="Internet outages">
					<h2>Internet outages</h2>
					<ul>
						{#each outages.slice(0, 10) as o (o.id)}
							<li>
								<a href={o.link} target="_blank" rel="noopener noreferrer"
									>{o.countries.length > 0 ? nameOf(o.countries) : o.scope}</a
								>
								<p class="meta">
									<span class:red={!o.to}>{o.to ? `Ended ${ago(o.to)}` : 'Ongoing'}</span>
									<span>{o.cause}</span><span>began {ago(o.from)}</span>
								</p>
							</li>
						{:else}
							<li class="empty">No outages in the last four weeks.</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if advice.length > 0}
				<section aria-label="US travel warnings">
					<h2>US travel warnings</h2>
					<ul>
						{#each advice.slice(0, 6) as [code, a] (code)}
							<li>
								<a href={a.link} target="_blank" rel="noopener noreferrer"
									>{country(code)?.name}: {US_ADVICE[a.level].toLowerCase()}</a
								>
								<p class="what">{a.why}</p>
								<p class="meta">
									<span class:red={a.level === 4}>Level {a.level} of 4</span>
									<span>updated {day(a.updated)}</span>
								</p>
							</li>
						{/each}
					</ul>
					<p class="note">
						“Do not travel” applies to {avoid.length}
						{avoid.length === 1 ? 'place' : 'places'}:
						{#each avoid as c, i (c.code)}{i > 0 ? ', ' : ''}<button
								onclick={() => void goto(`${base}/?country=${c.code}`)}>{c.name}</button
							>{/each}.
					</p>
				</section>
			{/if}

			<section aria-label="Earthquakes">
				<h2>Earthquakes this week, magnitude 4.5 and up</h2>
				{#if quakes.length > 0}
					<QuakeChart {quakes} now={live.now} />
					<ul>
						{#each strongest as q (q.id)}
							<li>
								<a href={q.url} target="_blank" rel="noopener noreferrer"
									>M{q.magnitude.toFixed(1)}, {q.place}</a
								>
								<p class="meta">
									<span>{ago(q.time)}</span><span>{Math.round(q.depth)} km deep</span>
									{#if q.tsunami}<span class="orange">Tsunami information issued</span>{/if}
								</p>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty">
						{world.quakes.length > 0
							? 'None there this week.'
							: 'Waiting for the US Geological Survey.'}
					</p>
				{/if}
			</section>

			<section aria-label="Software under attack">
				<h2>Software under attack</h2>
				<ul>
					{#each flaws.slice(0, 12) as v (v.id)}
						<li>
							<a href={v.url} target="_blank" rel="noopener noreferrer">{v.product}</a>
							<p class="what">{v.what}</p>
							<p class="meta">
								<span>{v.id}</span><span>added {day(v.added)}</span>
								{#if v.ransomware}<span class="red">Used in ransomware</span>{/if}
							</p>
						</li>
					{:else}
						<li class="empty">
							{failed
								? 'The CISA list is not answering.'
								: exploited
									? `None about ${world.focusName}.`
									: 'Loading the CISA list…'}
						</li>
					{/each}
				</ul>
				<p class="note">
					Flaws that CISA, the US cyber agency, knows attackers are using, newest first.
				</p>
			</section>
		</div>
	</div>
</div>

<style>
	.columns {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 44px 56px;
	}

	section + section {
		margin-top: 44px;
	}

	h2 {
		margin-bottom: 6px;
		font-size: 17px;
	}

	li {
		padding: 11px 0;
		border-bottom: 1px solid var(--line);
	}

	li a {
		font-size: 15px;
		font-weight: 500;
	}

	.meta {
		margin-top: 3px;
	}

	.note button {
		color: var(--accent);
	}

	.meta button {
		color: var(--ink-2);
	}

	.meta button:hover {
		text-decoration: underline;
	}

	.what,
	.note {
		color: var(--ink-2);
		font-size: 13px;
	}

	.note {
		margin-top: 10px;
	}

	.note a {
		color: var(--accent);
	}

	.orange {
		color: #ffd76b;
	}

	.red {
		color: var(--signal);
	}

	@media (max-width: 860px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
			gap: 36px;
		}
	}
</style>
