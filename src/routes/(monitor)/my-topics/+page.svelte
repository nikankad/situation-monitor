<!-- The reader's own topics: make them, change them, and choose what the site shows. -->
<script lang="ts">
	import { account } from '$lib/monitor/account.svelte';
	import { goto, replaceState } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { count, WINDOW } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import { notifier } from '$lib/monitor/notify.svelte';
	import { describeTopic, packTopics, unpackTopics, type TopicFields } from '$lib/monitor/topics';
	import { myTopics } from '$lib/monitor/topics.svelte';
	import HourChart from '$lib/monitor/ui/HourChart.svelte';
	import StoryItem from '$lib/monitor/ui/StoryItem.svelte';
	import TopicForm from '$lib/monitor/ui/TopicForm.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const STORIES = 4;

	/** The topic being changed, "new", or nothing */
	let editing = $state<string | null>(null);
	let copied = $state(false);
	/** Topics from a link someone shared, waiting for a yes */
	let offered = $state.raw<TopicFields[]>([]);

	onMount(() => {
		const packed = /^#add=(.+)$/.exec(page.url.hash)?.[1];
		if (packed) offered = unpackTopics(packed).filter((t) => !myTopics.find(t));
	});

	function answer(accept: boolean) {
		if (accept) for (const t of offered) myTopics.add(t);
		offered = [];
		replaceState(`${base}/my-topics`, {});
	}

	async function share() {
		const link = `${page.url.origin}${base}/my-topics#add=${packTopics(myTopics.items)}`;
		try {
			await navigator.clipboard.writeText(link);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			window.prompt('Copy this link', link);
		}
	}

	const names = $derived(
		world.suggested
			.map((t): TopicFields => ({ name: t.name, words: [t.name], not: [], countries: [] }))
			.filter((t) => !myTopics.find(t))
			.slice(0, 12)
	);
	const countries = $derived(world.busiest.filter((r) => !myTopics.hasCountry(r.code)).slice(0, 8));

	const open = (code: string) => void goto(`${base}/?country=${code}`);
	function show(id: string) {
		myTopics.showOnly(id);
		void goto(`${base}/`);
	}
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>My topics</h1>
			<p>
				Choose what you want to follow. Select topics in the bar above and every page shows only the
				news about them. {account.user
					? 'Your topics are saved in your account.'
					: 'Your topics are saved in this browser.'}
			</p>
		</div>
		<div class="tools">
			{#if editing !== 'new'}
				<button class="button main" onclick={() => (editing = 'new')}>New topic</button>
			{/if}
			{#if myTopics.items.length > 0}
				<button class="button" onclick={share}
					>{copied ? 'Link copied' : 'Copy link to share'}</button
				>
			{/if}
			{#if notifier.supported}
				<button
					class="button"
					aria-pressed={notifier.on}
					onclick={() => (notifier.on ? notifier.turnOff() : void notifier.turnOn())}
					>{notifier.on ? 'Notifications on' : 'Turn on notifications'}</button
				>
			{/if}
		</div>
	</div>

	{#if offered.length > 0}
		<section class="offer" aria-label="Shared topics">
			<h2>
				This link has {offered.length === 1 ? 'a topic' : `${offered.length} topics`} you don't have
			</h2>
			<ul>
				{#each offered as t, i (i)}<li><b>{t.name}</b> {describeTopic(t)}</li>{/each}
			</ul>
			<div class="tools">
				<button class="button main" onclick={() => answer(true)}>Add to my topics</button>
				<button class="button" onclick={() => answer(false)}>No thanks</button>
			</div>
		</section>
	{/if}

	{#if editing === 'new'}
		<div class="new">
			<TopicForm ondone={() => (editing = null)} oncancel={() => (editing = null)} />
		</div>
	{/if}

	{#if names.length + countries.length > 0}
		<section class="suggested" aria-label="In the news now">
			<h2>In the news now</h2>
			<p>Taken from the latest headlines. Select one to follow it.</p>
			<div>
				{#each names as t (t.name)}
					<button class="button" onclick={() => myTopics.add(t)}>{t.name}</button>
				{/each}
				{#each countries as r (r.code)}
					<button class="button" onclick={() => myTopics.toggleCountry(r.code)}>{r.name}</button>
				{/each}
			</div>
		</section>
	{/if}

	{#each world.mine as view, i (view.topic.id)}
		{@const { topic, stories, items, sources, hourly, recent, previous } = view}
		{#if editing === topic.id}
			<div class="new">
				<TopicForm {topic} ondone={() => (editing = null)} oncancel={() => (editing = null)} />
			</div>
		{:else}
			<section class="topic" aria-label={topic.name}>
				<div>
					<h2>{topic.name}</h2>
					<p class="what">{describeTopic(topic)}.</p>
					<p>
						{#if items.length > 0}
							{count(items.length)}
							{items.length === 1 ? 'headline' : 'headlines'} from {count(sources.length)}
							{sources.length === 1 ? 'outlet' : 'outlets'} in 24 hours. {count(recent)} in the last
							{WINDOW} hours, {count(previous)} in the {WINDOW} before.
						{:else}
							{live.ready
								? 'No headline in the last 24 hours. It shows here when one arrives.'
								: 'Loading headlines…'}
						{/if}
					</p>
					{#if items.length > 0}
						<HourChart counts={hourly} now={live.now} height={48} label="{topic.name} per hour" />
					{/if}
					<div class="tools">
						<button class="button" onclick={() => show(topic.id)}>Show only this</button>
						<button class="button" onclick={() => (editing = topic.id)}>Edit</button>
						{#if i > 0}
							<button class="button" onclick={() => myTopics.moveUp(topic.id)}>Move up</button>
						{/if}
						<button class="button" onclick={() => myTopics.remove(topic.id)}>Remove</button>
					</div>
				</div>
				<div>
					{#each stories.slice(0, STORIES) as story (story.id)}
						<StoryItem {story} oncountry={open} />
					{/each}
				</div>
			</section>
		{/if}
	{:else}
		{#if editing !== 'new'}
			<p class="empty">
				You have no topics yet. Make one from any words or countries you care about, or pick from
				the news above.
			</p>
		{/if}
	{/each}

	{#if myTopics.items.length > 0}
		<p class="note">
			A topic is found by the words in English headlines, so it misses articles that only mention it
			in the text.{#if notifier.on}
				Notifications arrive while the monitor is open in a tab.{/if}
		</p>
	{/if}
</div>

<style>
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.main {
		background: var(--ink);
		color: var(--bg);
	}

	.main:hover {
		background: var(--ink-2);
	}

	.new,
	.offer,
	.suggested {
		margin-bottom: 32px;
	}

	.offer {
		padding: 20px 24px;
		border-radius: var(--radius);
		background: var(--panel);
	}

	.offer ul {
		margin: 10px 0 16px;
		color: var(--ink-2);
	}

	.offer b {
		margin-right: 6px;
		color: var(--ink);
	}

	.suggested p,
	.topic p {
		margin-top: 4px;
		color: var(--ink-2);
	}

	.suggested div {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}

	.topic {
		display: grid;
		grid-template-columns: minmax(0, 420px) minmax(0, 1fr);
		gap: 16px 56px;
		padding: 24px 0 28px;
		border-top: 1px solid var(--line);
	}

	.topic h2 {
		font-size: 20px;
		overflow-wrap: anywhere;
	}

	.topic .what,
	.note {
		color: var(--ink-3);
		overflow-wrap: anywhere;
	}

	.topic .tools {
		margin-top: 16px;
	}

	.topic :global(figure) {
		margin-top: 14px;
	}

	@media (max-width: 900px) {
		.topic {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
