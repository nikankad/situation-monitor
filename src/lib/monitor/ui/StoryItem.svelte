<!-- One story. Opens to show which outlets carried it and when. -->
<script lang="ts">
	import { ago, clock, count } from '../derive';
	import { country } from '../countries';
	import { KINDS } from '../events';
	import { type WorldStory } from '../tags';
	import { preferences } from '../preferences.svelte';
	import { world } from '../world.svelte';
	import StoryTune from './StoryTune.svelte';

	interface Props {
		story: WorldStory;
		oncountry?: (code: string) => void;
		/** Country the reader is already looking at */
		without?: string;
		/** Why it is this high in the For you order */
		reasons?: string[];
	}

	let { story, oncountry, without, reasons }: Props = $props();

	const countries = $derived(story.countries.filter((c) => c !== without).slice(0, 4));
	const serious = $derived(story.kinds.includes('conflict') || story.kinds.includes('unrest'));
	/** First report from each outlet, earliest first */
	const outlets = $derived(
		[...story.items]
			.sort((a, b) => a.timestamp - b.timestamp)
			.filter((item, i, all) => all.findIndex((x) => x.source === item.source) === i)
	);
</script>

<article>
	<h3>
		<a
			href={story.items[0].link}
			target="_blank"
			rel="noopener noreferrer"
			onclick={() => preferences.open(story)}>{story.title}</a
		>
	</h3>
	{#if reasons}
		<p class="meta reasons">
			{#each reasons as reason (reason)}<span>{reason}</span>{/each}
		</p>
	{/if}
	<p class="meta">
		{#if world.isNew(story)}<span class="new">New</span>{/if}
		{#if story.kinds.length > 0}
			<span class:serious
				>{story.kinds
					.slice(0, 2)
					.map((k) => KINDS[k])
					.join(', ')}</span
			>
		{/if}
		{#if outlets.length === 1}<span>{outlets[0].source}</span>{/if}
		<time datetime={new Date(story.lastSeen).toISOString()}>{ago(story.lastSeen)}</time>
	</p>
	{#if outlets.length > 1}
		<details>
			<summary>{count(story.outlets)} outlets, first {outlets[0].source}</summary>
			<ol>
				{#each outlets as item (item.id)}
					<li>
						<time>{clock(item.timestamp)}</time>
						<a
							href={item.link}
							target="_blank"
							rel="noopener noreferrer"
							onclick={() => preferences.open(story)}
						>
							<b>{item.source}</b>
							{item.title}
						</a>
					</li>
				{/each}
			</ol>
			{#if story.outlets > outlets.length}
				<p>and {count(story.outlets - outlets.length)} more</p>
			{/if}
		</details>
	{/if}
	{#if oncountry && countries.length > 0}
		<p class="countries">
			{#each countries as code (code)}
				<button onclick={() => oncountry(code)}>{country(code)?.name}</button>
			{/each}
		</p>
	{/if}
	{#if reasons}<StoryTune {story} />{/if}
</article>

<style>
	.meta.reasons {
		color: var(--accent);
	}

	article {
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
	}

	h3 {
		font-size: 15px;
		font-weight: 500;
		line-height: 1.35;
		text-wrap: pretty;
	}

	.meta {
		margin-top: 5px;
	}

	.serious {
		color: var(--signal);
	}

	.new {
		padding: 0 6px;
		border-radius: var(--radius);
		background: var(--accent);
		color: var(--bg);
		font-size: 12px;
		font-weight: 600;
	}

	details {
		margin-top: 5px;
		font-size: 13px;
		color: var(--ink-2);
	}

	summary {
		cursor: pointer;
		width: fit-content;
	}

	summary:hover {
		color: var(--ink);
	}

	ol {
		margin: 8px 0 4px;
	}

	li {
		display: grid;
		grid-template-columns: 44px 1fr;
		padding: 4px 0;
	}

	b {
		font-weight: 600;
		color: var(--ink);
	}

	.countries {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 8px;
	}

	.countries button {
		padding: 2px 8px;
		border-radius: var(--radius);
		background: var(--raise);
		color: var(--ink-2);
		font-size: 13px;
	}

	.countries button:hover {
		color: var(--ink);
		background: var(--line-2);
	}
</style>
