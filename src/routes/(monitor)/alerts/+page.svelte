<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { onMount } from 'svelte';
	import { country } from '$lib/monitor/countries';
	import { ago } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import { fetchExploited, type Exploited } from '$lib/monitor/signals';
	import QuakeChart from '$lib/monitor/ui/QuakeChart.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const alerts = $derived(world.disasters.filter((d) => d.alert !== 'Green'));
	const minor = $derived(world.disasters.length - alerts.length);
	const strongest = $derived(
		[...world.quakes].sort((a, b) => b.magnitude - a.magnitude).slice(0, 6)
	);

	// Two megabytes, so only for readers who open this page
	let exploited = $state.raw<Exploited[] | null>(null);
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
				Disasters, earthquakes, disease outbreaks and software under attack, from the bodies that
				track them.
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
					{#each world.outbreaks.slice(0, 12) as o (o.id)}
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
						<li class="empty">Waiting for the World Health Organization.</li>
					{/each}
				</ul>
			</section>
		</div>
		<div>
			<section aria-label="Earthquakes">
				<h2>Earthquakes this week, magnitude 4.5 and up</h2>
				{#if world.quakes.length > 0}
					<QuakeChart quakes={world.quakes} now={live.now} />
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
					<p class="empty">Waiting for the US Geological Survey.</p>
				{/if}
			</section>

			<section aria-label="Software under attack">
				<h2>Software under attack</h2>
				<ul>
					{#each (exploited ?? []).slice(0, 12) as v (v.id)}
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
							{failed ? 'The CISA list is not answering.' : 'Loading the CISA list…'}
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
