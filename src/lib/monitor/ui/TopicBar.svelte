<!-- Under the menu on every page: choose what the whole site is about. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { count } from '../derive';
	import { nameOf } from '../situations';
	import { myTopics } from '../topics.svelte';
	import { world } from '../world.svelte';

	/** The page, as in "/map" */
	let { here }: { here: string } = $props();

	const PLACES = new Set(['/map', '/alerts', '/changes']);
	const LEVELS = new Set(['/', '/countries']);
	const ALWAYS_ALL = new Set(['/sea-air', '/about', '/my-topics', '/account']);

	/** The reader chose the countries, so there is no need to name them */
	const chosen = $derived(world.focus.every((v) => v.topic.countries.length > 0));
	const note = $derived.by(() => {
		if (!world.focused) return '';
		if (ALWAYS_ALL.has(here))
			return here === '/my-topics' || here === '/account'
				? ''
				: 'This page always shows everything';
		if (LEVELS.has(here)) return 'Watch levels still count all news';
		if (PLACES.has(here) && world.focusPlaces.length > 0 && !chosen) {
			return `Including ${nameOf(world.focusPlaces.slice(0, 4), true)}${world.focusPlaces.length > 4 ? ' and more' : ''}`;
		}
		return '';
	});
</script>

<div class="topics" role="group" aria-label="What the site shows">
	<button aria-pressed={!world.focused} onclick={() => myTopics.showAllNews()}>All news</button>
	{#each world.mine as { topic, items } (topic.id)}
		<button aria-pressed={myTopics.isShown(topic.id)} onclick={() => myTopics.toggle(topic.id)}
			>{topic.name} <span>{count(items.length)}</span></button
		>
	{/each}
	<a href="{base}/my-topics">{myTopics.items.length > 0 ? 'Edit topics' : 'Add your own topics'}</a>
	{#if note}<p>{note}</p>{/if}
</div>

<style>
	.topics {
		display: flex;
		align-items: center;
		gap: 4px;
		height: 44px;
		padding: 0 20px;
		overflow-x: auto;
		border-bottom: 1px solid var(--line);
		background: var(--bg);
		white-space: nowrap;
		scrollbar-width: none;
	}

	button {
		flex: none;
		height: 28px;
		padding: 0 10px;
		border-radius: var(--radius);
		color: var(--ink-2);
	}

	button:hover {
		color: var(--ink);
	}

	button span {
		color: var(--ink-3);
		font-size: 13px;
	}

	button[aria-pressed='true'] {
		background: var(--line-2);
		color: var(--ink);
	}

	button[aria-pressed='true'] span {
		color: var(--ink-2);
	}

	button:focus-visible,
	a:focus-visible {
		outline-offset: -2px;
	}

	a {
		flex: none;
		padding: 0 10px;
		color: var(--accent);
	}

	p {
		margin-left: auto;
		padding-left: 20px;
		color: var(--ink-3);
		font-size: 13px;
	}

	@media (max-width: 1400px) {
		.topics {
			padding: 0 12px;
		}
	}

	@media print {
		.topics {
			display: none;
		}
	}
</style>
