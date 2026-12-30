<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { country } from '$lib/monitor/countries';
	import { KINDS, type Kind } from '$lib/monitor/events';
	import { live } from '$lib/monitor/live.svelte';
	import LoggedEvents from '$lib/monitor/ui/LoggedEvents.svelte';
	import StoryItem from '$lib/monitor/ui/StoryItem.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const STEP = 40;

	let words = $state(page.url.searchParams.get('q') ?? '');
	let order = $state<'you' | 'top' | 'latest'>('top');
	const reasons = $derived(new Map(world.forYou.map((p) => [p.story.id, p.reasons])));
	let onlyNew = $state(false);
	let everything = $state(false);
	let shown = $state(STEP);

	// Kind and country live in the address, so a filtered list can be shared
	const kind = $derived(page.url.searchParams.get('kind') as Kind | null);
	const code = $derived(page.url.searchParams.get('country'));

	function filter(key: 'kind' | 'country', value: string | null) {
		const query = new URLSearchParams(page.url.searchParams);
		if (value && query.get(key) !== value) query.set(key, value);
		else query.delete(key);
		shown = STEP;
		void goto(`${base}/stories${query.size ? `?${query}` : ''}`, {
			keepFocus: true,
			noScroll: true
		});
	}

	const matching = $derived.by(() => {
		const q = words.trim().toLowerCase();
		const pool = everything ? world.allStories : world.stories;
		const ordered =
			order === 'you'
				? world.forYou.map((p) => p.story)
				: order === 'top'
					? pool
					: [...pool].sort((a, b) => b.lastSeen - a.lastSeen);
		return ordered.filter(
			(s) =>
				(!code || s.countries.includes(code)) &&
				(!onlyNew || world.isNew(s)) &&
				(!q || s.items.some((i) => `${i.title} ${i.source}`.toLowerCase().includes(q)))
		);
	});
	const stories = $derived(kind ? matching.filter((s) => s.kinds.includes(kind)) : matching);
	const kinds = $derived(
		(Object.keys(KINDS) as Kind[]).map((id) => ({
			id,
			count: matching.filter((s) => s.kinds.includes(id)).length
		}))
	);
	const outlets = $derived.by(() => {
		const totals = new Map<string, number>();
		for (const s of world.stories) {
			for (const source of s.sources) totals.set(source, (totals.get(source) ?? 0) + 1);
		}
		return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 12);
	});
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>
				{code
					? `Stories about ${country(code)?.name ?? code}`
					: world.focused
						? `Stories on ${world.focusName}`
						: 'Stories'}
			</h1>
			<p>The last 24 hours. Different headlines about the same event are grouped into one story.</p>
		</div>
		<div class="tools">
			<input
				class="field"
				type="search"
				placeholder="Filter by word or outlet"
				aria-label="Filter by word or outlet"
				bind:value={words}
			/>
			<div class="segments" role="group" aria-label="Order">
				<button aria-pressed={order === 'you'} onclick={() => (order = 'you')}>For you</button>
				<button aria-pressed={order === 'top'} onclick={() => (order = 'top')}>Most covered</button>
				<button aria-pressed={order === 'latest'} onclick={() => (order = 'latest')}>Latest</button>
			</div>
		</div>
	</div>

	<div class="kinds" role="group" aria-label="Kind of event">
		{#if code}
			<button class="button" onclick={() => filter('country', null)}>
				{country(code)?.name}, remove
			</button>
		{/if}
		{#each kinds as k (k.id)}
			<button class="button" aria-pressed={kind === k.id} onclick={() => filter('kind', k.id)}>
				{KINDS[k.id]} <span>{k.count}</span>
			</button>
		{/each}
		{#if world.newCount > 0}
			<button class="button" aria-pressed={onlyNew} onclick={() => (onlyNew = !onlyNew)}>
				New since last visit <span>{world.newCount}</span>
			</button>
		{/if}
		{#if !world.focused && order !== 'you'}
			<label><input type="checkbox" bind:checked={everything} />Include other news</label>
		{/if}
	</div>

	<div class="columns">
		<section aria-label="Stories">
			{#each stories.slice(0, shown) as story (story.id)}
				<StoryItem
					{story}
					reasons={order === 'you' ? reasons.get(story.id) : undefined}
					oncountry={(c) => filter('country', c)}
				/>
			{:else}
				<p class="empty">
					{live.ready ? 'No stories match. Remove a filter to see more.' : 'Loading headlines…'}
				</p>
			{/each}
			{#if stories.length > shown}
				<button class="button more" onclick={() => (shown += STEP)}>
					Show more of {stories.length}
				</button>
			{/if}
		</section>
		<aside>
			{#if world.dayLog.length > 0 && !world.focused}
				<h2>Day log</h2>
				<LoggedEvents events={world.dayLog.slice(0, 30)} />
			{:else if outlets.length > 0}
				<h2>Stories by outlet</h2>
				<ul>
					{#each outlets as [name, total] (name)}
						<li>
							<span>{name}</span>
							<span class="track"
								><span class="fill" style="width: {(total / outlets[0][1]) * 100}%"></span></span
							>
							<span class="total">{total}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</aside>
	</div>
</div>

<style>
	.tools,
	.kinds {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.tools input {
		width: 220px;
	}

	.kinds {
		margin-bottom: 12px;
	}

	label {
		display: flex;
		align-items: center;
		gap: 7px;
		padding-inline: 6px;
		color: var(--ink-2);
		white-space: nowrap;
	}

	label input {
		width: 16px;
		height: 16px;
		margin: 0;
		accent-color: var(--accent);
	}

	.kinds span {
		opacity: 0.65;
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 380px;
		gap: 56px;
	}

	aside {
		padding-top: 14px;
	}

	li {
		display: grid;
		grid-template-columns: 130px 1fr 28px;
		align-items: center;
		gap: 12px;
		padding: 7px 0;
	}

	.track {
		height: 6px;
	}

	.fill {
		display: block;
		height: 100%;
		background: var(--news-3);
	}

	.total {
		text-align: right;
	}

	ul {
		margin-top: 8px;
	}

	.more {
		margin-top: 20px;
	}

	@media (max-width: 1000px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
			gap: 24px;
		}
	}

	@media (max-width: 760px) {
		.kinds {
			flex-wrap: nowrap;
			margin-inline: -16px;
			padding-inline: 16px;
			overflow-x: auto;
			scrollbar-width: none;
		}

		.tools,
		.tools input {
			width: 100%;
		}
	}
</style>
