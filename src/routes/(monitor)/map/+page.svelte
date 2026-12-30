<!-- Where things happen, down to the city, with layers for what satellites, ships and aircraft show. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { archive } from '$lib/monitor/archive.svelte';
	import { country } from '$lib/monitor/countries';
	import { clock, count } from '$lib/monitor/derive';
	import {
		disasterMarks,
		eventMarks,
		LAYERS,
		signalMarks,
		type Layer,
		type Mark
	} from '$lib/monitor/marks';
	import IncidentMap from '$lib/monitor/ui/IncidentMap.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const NOTES: Partial<Record<Layer, string>> = {
		violence: 'Attacks and fighting reported in the last 24 hours',
		protest: 'Protests reported in the last 24 hours',
		threat: 'Threats and shows of force reported in the last 24 hours',
		deaths: 'Deaths in conflict that researchers have checked',
		aircraft: 'Those that broadcast their position; many switch it off',
		shipping: 'Hollow where traffic is far below usual or last year',
		heat: 'Mostly farm and forest fires. Constant heat, such as gas flares, is left out'
	};

	const all = $derived(
		[
			...eventMarks(archive.places),
			...disasterMarks(world.disasters),
			...signalMarks(archive.signals)
		].filter((m) => world.relevant(m.title, m.code ? [m.code] : []))
	);
	const layers = $derived(
		(Object.keys(LAYERS) as Layer[])
			.map((layer) => ({ layer, n: all.filter((m) => m.layer === layer).length }))
			.filter((l) => l.n > 0)
	);
	let on = $state<Layer[]>(['violence', 'protest', 'aircraft', 'shipping', 'disaster']);
	const marks = $derived(all.filter((m) => on.includes(m.layer)));

	let selected = $state.raw<Mark | null>(null);
	let inview = $state.raw<Mark[]>([]);
	let map = $state<IncidentMap>();

	const lists = $derived(
		layers
			.filter((l) => on.includes(l.layer) && l.layer !== 'heat')
			.map(({ layer }) => ({ layer, marks: inview.filter((m) => m.layer === layer) }))
			.filter((l) => l.marks.length > 0)
	);
	const each = $derived(lists.length === 1 ? 40 : 7);

	const toggle = (layer: Layer) =>
		(on = on.includes(layer) ? on.filter((l) => l !== layer) : [...on, layer]);

	function pick(mark: Mark) {
		selected = mark;
		map?.showMark(mark);
	}
</script>

{#snippet key(layer: Layer)}
	{@const { shape, color } = LAYERS[layer]}
	<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" style="color: {color}">
		{#if shape === 'circle'}<circle cx="7" cy="7" r="5.5" fill="currentColor" />
		{:else if shape === 'ring'}
			<circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.8" />
		{:else if shape === 'square'}<rect x="3" y="3" width="8" height="8" fill="currentColor" />
		{:else if shape === 'diamond'}<path d="M7 1l6 6-6 6-6-6z" fill="currentColor" />
		{:else if shape === 'triangle'}<path d="M7 1.5l6 10.5H1z" fill="currentColor" />
		{:else}<path d="M7 1l5 12-5-3-5 3z" fill="currentColor" />{/if}
	</svg>
{/snippet}

<div class="incidents">
	<section class="stage" aria-label="Map">
		<h1>Map</h1>
		<div class="layers" role="group" aria-label="Layers">
			{#each layers as { layer, n } (layer)}
				<button
					aria-pressed={on.includes(layer)}
					title={NOTES[layer]}
					onclick={() => toggle(layer)}
				>
					{@render key(layer)}{LAYERS[layer].name}
					<span>{count(n)}</span>
				</button>
			{:else}
				<p class="wait">
					{archive.state === 'waiting'
						? 'Loading places…'
						: world.focused
							? `Nothing on the map belongs to ${world.focusName}.`
							: 'Places are not available right now.'}
				</p>
			{/each}
		</div>
		<div class="map">
			<IncidentMap
				bind:this={map}
				bind:inview
				{marks}
				{selected}
				onselect={(mark) => (selected = mark)}
			/>
		</div>
		<p class="note">
			Software reads each place from the article, so an event can appear in the capital of the
			country it is about.
			{#if archive.countedTo}Reports up to {clock(archive.countedTo)}.{/if}
		</p>
	</section>

	<section class="side" aria-label="Places">
		{#if selected}
			<article aria-live="polite">
				<div class="top">
					<h2>{@render key(selected.layer)}{selected.title}</h2>
					<button onclick={() => (selected = null)}>Close</button>
				</div>
				{#each selected.lines as line (line)}<p>{line}</p>{/each}
				{#if selected.link}
					<p>
						<a href={selected.link.href} target="_blank" rel="noopener noreferrer"
							>{selected.link.text}</a
						>
					</p>
				{/if}
				{#if selected.code && country(selected.code)}
					<p>
						<a href="{base}/?country={selected.code}"
							>Everything on {country(selected.code)?.name}</a
						>
					</p>
				{/if}
			</article>
		{/if}
		{#each lists as l (l.layer)}
			<h2 class="layer">{LAYERS[l.layer].name}</h2>
			<ol>
				{#each l.marks.slice(0, each) as m (m.id)}
					<li>
						<button aria-pressed={selected?.id === m.id} onclick={() => pick(m)}>
							<span
								>{m.title}{#if m.code && m.layer !== 'aircraft' && m.layer !== 'disaster'}<i
										>{country(m.code)?.name}</i
									>{/if}</span
							>
							<b>{m.value}</b>
						</button>
					</li>
				{/each}
			</ol>
			{#if l.marks.length > each}
				<p class="more">
					{count(l.marks.length - each)} more here. Zoom in or turn other layers off to see them.
				</p>
			{/if}
		{:else}
			<p class="empty">Nothing here with these layers. Zoom out or turn on another one.</p>
		{/each}
	</section>
</div>

<style>
	.incidents {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 340px;
		height: calc(100vh - var(--top));
		min-height: 560px;
	}

	.stage {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	h1 {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.layers {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding: 14px 20px;
		border-bottom: 1px solid var(--line);
	}

	.layers button {
		display: flex;
		align-items: center;
		gap: 7px;
		height: 32px;
		padding: 0 11px;
		border-radius: var(--radius);
		color: var(--ink-3);
	}

	.layers button :global(svg) {
		opacity: 0.4;
	}

	.layers button[aria-pressed='true'] {
		background: var(--raise);
		color: var(--ink);
	}

	.layers button[aria-pressed='true'] :global(svg) {
		opacity: 1;
	}

	.layers span {
		color: var(--ink-3);
	}

	.wait {
		color: var(--ink-2);
	}

	.map {
		flex: 1;
		min-height: 0;
	}

	.note {
		padding: 10px 20px;
		border-top: 1px solid var(--line);
		color: var(--ink-3);
		font-size: 13px;
	}

	.side {
		overflow-y: auto;
		padding: 16px 20px 32px;
		border-left: 1px solid var(--line);
		background: var(--panel);
	}

	article {
		display: grid;
		gap: 4px;
		margin-bottom: 20px;
		padding: 14px 16px;
		border-radius: var(--radius);
		background: var(--raise);
		color: var(--ink-2);
	}

	.top {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 12px;
	}

	.top h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--ink);
		font-size: 17px;
	}

	article a {
		color: var(--accent);
	}

	.layer {
		margin: 18px 0 4px;
	}

	.layer:first-child {
		margin-top: 0;
	}

	li button {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		padding: 7px 0;
		border-bottom: 1px solid var(--line);
		text-align: left;
	}

	li button:hover,
	li button[aria-pressed='true'] {
		background: var(--raise);
	}

	li i {
		margin-left: 8px;
		color: var(--ink-3);
		font-style: normal;
	}

	li b {
		font-weight: 500;
		white-space: nowrap;
	}

	.more {
		padding-top: 6px;
		color: var(--ink-3);
		font-size: 13px;
	}

	@media (max-width: 860px) {
		.incidents {
			display: block;
			height: auto;
			padding-bottom: 72px;
		}

		.layers {
			flex-wrap: nowrap;
			overflow-x: auto;
			padding: 12px 16px;
		}

		.layers button {
			flex: none;
		}

		.map {
			flex: none;
			height: 62vh;
		}

		.side {
			border-left: 0;
		}
	}
</style>
