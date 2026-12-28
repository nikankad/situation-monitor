<!-- What sources other than news show about a place: each with its number and where it is from. -->
<script lang="ts">
	import type { Sign } from '../signs';

	let { signs }: { signs: Sign[] } = $props();
</script>

<dl>
	{#each signs as s (s.key)}
		<dt>{s.label}</dt>
		<dd>
			{s.text}
			<a href={s.link} target="_blank" rel="noopener noreferrer">{s.source}</a>
		</dd>
	{/each}
</dl>

<style>
	dt {
		font-weight: 500;
	}

	dd {
		padding-bottom: 12px;
		color: var(--ink-2);
	}

	a {
		color: var(--ink-3);
		font-size: 13px;
		white-space: nowrap;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
