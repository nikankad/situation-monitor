<!-- Under a story in the For you order: ask for more or less of what it is about. -->
<script lang="ts">
	import { preferences } from '../preferences.svelte';
	import { subjectName, subjectsOf } from '../profile';
	import type { WorldStory } from '../tags';

	let { story }: { story: WorldStory } = $props();

	const subjects = $derived([
		...subjectsOf({ countries: story.countries.slice(0, 3), kinds: [] }),
		...subjectsOf({ countries: [], kinds: story.kinds.slice(0, 2) })
	]);
	const outlets = $derived([...new Set(story.items.map((i) => i.source))].slice(0, 3));
	const taste = $derived(preferences.current.taste);
</script>

<details>
	<summary>More or less like this</summary>
	<ul>
		{#each subjects as subject (subject)}
			<li>
				<span>{subjectName(subject)}</span>
				<button
					aria-label="More on {subjectName(subject)}"
					aria-pressed={taste[subject] === 1}
					onclick={() => preferences.want(subject, 1)}>More</button
				>
				<button
					aria-label="Less on {subjectName(subject)}"
					aria-pressed={taste[subject] === -1}
					onclick={() => preferences.want(subject, -1)}>Less</button
				>
			</li>
		{/each}
		{#each outlets as outlet (outlet)}
			<li>
				<span>{outlet}</span>
				<button aria-label="Hide {outlet}" onclick={() => preferences.hide(outlet)}>Hide</button>
			</li>
		{/each}
	</ul>
</details>

<style>
	details {
		margin-top: 4px;
		font-size: 13px;
	}

	summary {
		width: fit-content;
		color: var(--ink-2);
		cursor: pointer;
	}

	summary:hover {
		color: var(--ink);
	}

	ul {
		margin-top: 6px;
	}

	li {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 3px 0;
	}

	li span {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	button {
		height: 28px;
		padding: 0 10px;
		border-radius: var(--radius);
		background: var(--raise);
		color: var(--ink-2);
	}

	button:hover {
		color: var(--ink);
	}

	button[aria-pressed='true'] {
		background: var(--ink);
		color: var(--bg);
	}
</style>
