<!--
	Headlines as they arrive, newest on top. While the reader is further down the list, or has
	paused it, the list holds still and a button says how many are waiting.
-->
<script lang="ts">
	import { preferences } from '../preferences.svelte';
	import { onMount } from 'svelte';
	import { country } from '../countries';
	import { clock } from '../derive';
	import { KINDS, SERIOUS } from '../events';
	import { live } from '../live.svelte';
	import type { StoryItem } from '../types';
	import { tagsFor } from '../tags';

	interface Props {
		items: StoryItem[];
		/** Narrow column: the outlet goes under the headline */
		compact?: boolean;
		paused?: boolean;
		oncountry?: (code: string) => void;
	}

	let { items, compact = false, paused = $bindable(false), oncountry }: Props = $props();

	const PAGE = 60;

	let top = $state<HTMLElement>();
	let atTop = $state(true);
	let size = $state(PAGE);
	/** What was on show when the list stopped moving. */
	let held = $state.raw<{ ids: Set<string>; newest: number } | null>(null);

	onMount(() => {
		const watcher = new IntersectionObserver(([entry]) => (atTop = entry.isIntersecting));
		if (top) watcher.observe(top);
		return () => watcher.disconnect();
	});

	const still = $derived(paused || !atTop);
	$effect(() => {
		if (!still) held = null;
		else held ??= { ids: new Set(items.map((i) => i.id)), newest: items[0]?.timestamp ?? 0 };
	});

	/** Newer headlines wait. Older ones, still loading, slip into place further down. */
	const waiting = $derived.by(() => {
		const known = held;
		return known ? items.filter((i) => i.timestamp > known.newest && !known.ids.has(i.id)) : [];
	});
	const shown = $derived.by(() => {
		if (waiting.length === 0) return items;
		const late = new Set(waiting.map((i) => i.id));
		return items.filter((i) => !late.has(i.id));
	});
	const fresh = $derived(new Set(live.arrivals.map((i) => i.id)));

	function showWaiting() {
		paused = false;
		held = null;
		top?.scrollIntoView({ block: 'center' });
	}

	/** Label for a new day or hour, when it differs from the headline above. */
	function hourOf(item: StoryItem): string {
		const time = new Date(item.timestamp);
		const today = time.toDateString() === new Date(live.now).toDateString();
		return `${today ? '' : 'Yesterday '}${String(time.getHours()).padStart(2, '0')}:00`;
	}
</script>

<div class="live" class:compact>
	<div class="top" bind:this={top}></div>
	{#if waiting.length > 0}
		<div class="waiting">
			<button onclick={showWaiting}>
				{waiting.length} new {waiting.length === 1 ? 'headline' : 'headlines'}
			</button>
		</div>
	{/if}
	<ol>
		{#each shown.slice(0, size) as item, i (item.id)}
			{@const tags = tagsFor(item.title)}
			{@const hour = hourOf(item)}
			{#if i > 0 && hour !== hourOf(shown[i - 1])}
				<li class="hour" aria-hidden="true">{hourOf(shown[i - 1])}</li>
			{/if}
			<li class="row" class:fresh={fresh.has(item.id)}>
				<time datetime={new Date(item.timestamp).toISOString()}>{clock(item.timestamp)}</time>
				<div>
					<a
						href={item.link}
						target="_blank"
						rel="noopener noreferrer"
						onclick={() => preferences.open(item)}
					>
						{#if item.urgent}<b class="urgent">Breaking</b>{/if}
						{item.title}
					</a>
					<p class="meta">
						<span class="source">{item.source}</span>
						{#each tags.kinds.slice(0, 2) as kind (kind)}
							<span class:serious={SERIOUS.has(kind)}>{KINDS[kind]}</span>
						{/each}
						{#if oncountry}
							{#each tags.countries.slice(0, 3) as code (code)}
								<button onclick={() => oncountry(code)}>{country(code)?.name}</button>
							{/each}
						{/if}
					</p>
				</div>
			</li>
		{/each}
	</ol>
	{#if shown.length > size}
		<button class="button" onclick={() => (size += PAGE)}>Show earlier headlines</button>
	{/if}
</div>

<style>
	.live {
		position: relative;
	}

	.top {
		position: absolute;
		top: 0;
		width: 1px;
		height: 60px;
		pointer-events: none;
	}

	.waiting {
		position: sticky;
		top: calc(var(--top) + 8px);
		z-index: 2;
		display: flex;
		justify-content: center;
		height: 0;
	}

	.compact .waiting {
		top: 8px;
	}

	.waiting button {
		height: 34px;
		padding: 0 16px;
		border-radius: var(--radius);
		background: var(--accent);
		color: var(--bg);
		font-weight: 600;
	}

	.row {
		display: grid;
		grid-template-columns: 56px minmax(0, 1fr);
		padding: 11px 0;
		border-bottom: 1px solid var(--line);
	}

	.compact .row {
		grid-template-columns: 46px minmax(0, 1fr);
	}

	time {
		color: var(--ink-3);
		font-size: 13px;
		line-height: 21px;
	}

	a {
		font-size: 16px;
		font-weight: 500;
		line-height: 1.35;
		text-wrap: pretty;
	}

	.compact a {
		font-size: 14px;
	}

	.meta {
		margin-top: 3px;
	}

	.source {
		color: var(--ink-2);
	}

	.serious {
		color: var(--signal);
	}

	.meta button {
		color: var(--ink-3);
	}

	.meta button:hover {
		color: var(--ink);
		text-decoration: underline;
	}

	.urgent {
		margin-right: 4px;
		padding: 1px 6px;
		border-radius: var(--radius);
		background: var(--signal);
		color: var(--bg);
		font-size: 12px;
		font-weight: 600;
	}

	.hour {
		padding: 18px 0 6px;
		border-bottom: 1px solid var(--line);
		color: var(--ink-3);
		font-size: 13px;
	}

	.button {
		margin-top: 16px;
	}

	.fresh {
		animation: arrive 3s ease-out;
	}

	@keyframes arrive {
		from {
			background: color-mix(in srgb, var(--accent) 28%, transparent);
			transform: translateY(-8px);
			opacity: 0;
		}

		12% {
			transform: none;
			opacity: 1;
		}
	}
</style>
