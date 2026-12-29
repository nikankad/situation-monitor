<!-- One development in a situation: its headline, who carried it, and the other reports. -->
<script lang="ts">
	import { ago, count } from '../derive';
	import { live } from '../live.svelte';
	import type { SituationEvent } from '../situations';
	import { world } from '../world.svelte';

	let { event, large = false }: { event: SituationEvent; large?: boolean } = $props();

	const lead = $derived(event.stories[0]);
	/** Only the last 24 hours are known, so an older start can't be told */
	const fresh = $derived(live.now - event.firstSeen < 22 * 60 * 60 * 1000);
	/** One report from each outlet, with the headlines that differ from the one shown */
	const reports = $derived(
		event.stories
			.flatMap((s) => s.items)
			.filter((item, i, all) => all.findIndex((x) => x.source === item.source) === i)
			.filter((item) => item.id !== lead.items[0].id)
			.slice(0, 8)
	);
</script>

<article class:large>
	<h3>
		<a href={lead.items[0].link} target="_blank" rel="noopener noreferrer">{event.title}</a>
	</h3>
	<p class="meta">
		{#if world.isNew(lead)}<span class="new">New</span>{/if}
		<span>{lead.items[0].source}</span>
		<span
			>{event.outlets === 1 ? 'only this outlet' : `${count(event.outlets)} outlets in all`}</span
		>
		<time datetime={new Date(event.firstSeen).toISOString()}
			>{fresh ? `first ${ago(event.firstSeen)}` : 'since yesterday'}</time
		>
	</p>
	{#if reports.length > 0}
		<details>
			<summary>Other reports</summary>
			<ul>
				{#each reports as item (item.id)}
					<li>
						<a href={item.link} target="_blank" rel="noopener noreferrer"
							><b>{item.source}</b> {item.title}</a
						>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</article>

<style>
	article {
		padding: 12px 0;
		border-bottom: 1px solid var(--line);
	}

	h3 {
		font-size: 15px;
		font-weight: 500;
		line-height: 1.4;
		text-wrap: pretty;
	}

	.large.large h3 {
		font-size: 19px;
		font-weight: 600;
		line-height: 1.3;
	}

	.meta {
		margin-top: 4px;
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
		margin-top: 4px;
		color: var(--ink-2);
		font-size: 13px;
	}

	summary {
		width: fit-content;
		cursor: pointer;
	}

	summary:hover {
		color: var(--ink);
	}

	ul {
		margin-top: 6px;
	}

	li {
		padding: 3px 0;
	}

	b {
		color: var(--ink);
		font-weight: 600;
	}
</style>
