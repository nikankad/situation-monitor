<!-- The briefing an AI model wrote from the day's stories, with the reports it rests on. -->
<script lang="ts">
	import type { Analysis } from '$lib/archive/types';
	import { ago } from '../derive';

	let { analysis }: { analysis: Analysis } = $props();
</script>

<section aria-label="Analysis written by AI">
	<p class="label">
		Analysis written by AI, {ago(analysis.at)}. It can be wrong; check the reports.
	</p>
	<h2>{analysis.headline}</h2>
	<p>{analysis.overview}</p>
	{#each analysis.sections as s (s.title)}
		<details>
			<summary>{s.title}</summary>
			<p>{s.text}</p>
			{#if s.watch}<p><b>What to watch:</b> {s.watch}</p>{/if}
			<ul>
				{#each s.sources as source (source.link)}
					<li>
						<a href={source.link} target="_blank" rel="noopener noreferrer"
							><b>{source.source}</b> {source.title}</a
						>
					</li>
				{/each}
			</ul>
		</details>
	{/each}
	{#if analysis.connections}<p><b>How it connects:</b> {analysis.connections}</p>{/if}
	{#if analysis.uncertain}<p><b>What is unclear:</b> {analysis.uncertain}</p>{/if}
</section>

<style>
	section {
		margin-top: 32px;
		padding: 22px 24px 24px;
		border-radius: var(--radius);
		background: var(--panel);
		font-size: 16px;
		line-height: 1.55;
	}

	.label {
		color: var(--ink-3);
		font-size: 13px;
	}

	h2 {
		margin-top: 8px;
		font-size: 22px;
	}

	section > p:not(.label) {
		margin-top: 12px;
	}

	details {
		margin-top: 12px;
		padding-top: 12px;
		border-top: 1px solid var(--line);
	}

	summary {
		font-weight: 600;
		cursor: pointer;
	}

	details p {
		margin-top: 8px;
	}

	ul {
		margin-top: 8px;
		color: var(--ink-2);
		font-size: 13px;
	}

	li {
		padding: 3px 0;
	}

	b {
		color: var(--ink);
		font-weight: 600;
	}
</style>
