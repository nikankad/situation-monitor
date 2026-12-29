<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { COUNTRIES, country } from '$lib/monitor/countries';
	import { notifier } from '$lib/monitor/notify.svelte';
	import LevelTag from '$lib/monitor/ui/LevelTag.svelte';
	import StoryItem from '$lib/monitor/ui/StoryItem.svelte';
	import { watchList } from '$lib/monitor/watch.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const STORIES = 6;

	let words = $state('');
	let message = $state('');

	function add(e: SubmitEvent) {
		e.preventDefault();
		const text = words.trim();
		if (!text) return;
		// Typing a country's name follows the country, which also matches its people and capital
		const match = COUNTRIES.find((c) => c.name.toLowerCase() === text.toLowerCase());
		if (match ? watchList.hasCountry(match.code) : !watchList.addWords(text)) {
			message = `You already follow ${text}.`;
			return;
		}
		if (match) watchList.toggleCountry(match.code);
		message = '';
		words = '';
	}
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>Watchlist</h1>
			<p>Countries and words you follow. The list is saved in this browser only.</p>
		</div>
		{#if notifier.supported}
			<button
				class="button"
				aria-pressed={notifier.on}
				onclick={() => (notifier.on ? notifier.turnOff() : void notifier.turnOn())}
				>{notifier.on ? 'Notifications on' : 'Turn on notifications'}</button
			>
		{/if}
	</div>

	<form onsubmit={add}>
		<label for="words">Country or words to follow, separated by commas</label>
		<div>
			<input
				id="words"
				class="field"
				placeholder="Taiwan, or chip exports, TSMC"
				bind:value={words}
			/>
			<button class="button">Follow</button>
		</div>
		<p role="status">{message}</p>
	</form>

	{#if world.watched.length === 0}
		<p class="empty">
			You don't follow anything yet. Add a country or some words above, or choose Follow on any
			country.
		</p>
	{:else}
		<div class="cards">
			{#each world.watched as { item, stories } (item.id)}
				{@const row = item.kind === 'country' ? world.byCode.get(item.value) : undefined}
				<section aria-label={row?.name ?? item.value}>
					<header>
						<h2>
							{#if row}
								<a href="{base}/?country={row.code}">{country(item.value)?.name}</a>
							{:else}{item.value}{/if}
						</h2>
						<button onclick={() => watchList.remove(item.id)}>Remove</button>
					</header>
					<p class="status">
						{#if row}<LevelTag level={row.level} />{/if}
						<span>{stories.length} {stories.length === 1 ? 'story' : 'stories'} in 24 hours</span>
					</p>
					{#each stories.slice(0, STORIES) as story (story.id)}
						<StoryItem {story} oncountry={(c) => void goto(`${base}/?country=${c}`)} />
					{/each}
				</section>
			{/each}
		</div>
	{/if}
	{#if notifier.on}
		<p class="note">Notifications arrive while the monitor is open in a tab.</p>
	{/if}
</div>

<style>
	form {
		margin-bottom: 28px;
	}

	form div {
		display: flex;
		gap: 8px;
		margin-top: 6px;
	}

	form input {
		flex: 1;
		max-width: 420px;
		min-width: 0;
	}

	label,
	form p,
	.status {
		color: var(--ink-2);
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(360px, 100%), 1fr));
		gap: 20px;
		align-items: start;
	}

	section {
		padding: 18px 20px 6px;
		border-radius: var(--radius);
		background: var(--panel);
	}

	header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}

	h2 {
		font-size: 19px;
	}

	header button {
		color: var(--ink-3);
	}

	header button:hover {
		color: var(--ink);
	}

	.status {
		display: flex;
		gap: 14px;
		margin: 6px 0 8px;
	}

	.note {
		margin-top: 20px;
		color: var(--ink-3);
	}
</style>
