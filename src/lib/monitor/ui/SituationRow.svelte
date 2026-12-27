<!-- One situation in a list: its name, whether violence is up, and its main headline. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { violenceSentence } from '../briefing';
	import type { Situation } from '../situations';
	import TrendTag from './TrendTag.svelte';

	let { situation }: { situation: Situation } = $props();
</script>

<a href="{base}/situation?id={situation.id}">
	<span class="name">{situation.name}</span>
	{#if situation.violence && violenceSentence(situation)}
		<TrendTag trend={situation.violence.trend} />
	{/if}
	<span class="top">{situation.events[0].title}</span>
</a>

<style>
	a {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 3px 12px;
		padding: 12px 0;
		border-bottom: 1px solid var(--line);
	}

	a:hover {
		text-decoration: none;
	}

	a:hover .name {
		text-decoration: underline;
	}

	.name {
		font-size: 15px;
		font-weight: 500;
		line-height: 1.35;
	}

	.top {
		grid-column: 1 / -1;
		display: -webkit-box;
		overflow: hidden;
		color: var(--ink-2);
		font-size: 13px;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
</style>
