<!-- Make or change a topic, with what it would match shown while typing. -->
<script lang="ts">
	import { COUNTRIES, country } from '../countries';
	import { ago, count } from '../derive';
	import { live } from '../live.svelte';
	import { cleanTopic, describeTopic, splitWords, type Topic } from '../topics';
	import { myTopics } from '../topics.svelte';
	import { world } from '../world.svelte';

	interface Props {
		/** The topic to change, or nothing to make a new one */
		topic?: Topic;
		ondone: (topic: Topic) => void;
		oncancel: () => void;
	}

	let { topic, ondone, oncancel }: Props = $props();

	const SAMPLES = 4;
	const uid = $props.id();

	// The form starts from the topic and then goes its own way until it is saved
	// svelte-ignore state_referenced_locally
	const start = topic;
	let name = $state(start?.name ?? '');
	let words = $state(start?.words.join(', ') ?? '');
	let not = $state(start?.not.join(', ') ?? '');
	let countries = $state<string[]>(start?.countries ?? []);
	let message = $state('');

	const byName = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
	const fields = $derived(
		cleanTopic({ name, words: splitWords(words), not: splitWords(not), countries })
	);
	const matching = $derived(fields ? world.tryOut(fields) : []);
	const outlets = $derived(new Set(matching.flatMap((s) => s.sources)).size);
	const samples = $derived([...matching].sort((a, b) => b.lastSeen - a.lastSeen).slice(0, SAMPLES));

	function save(e: SubmitEvent) {
		e.preventDefault();
		if (!fields) {
			message = 'Give the topic a name, some words or a country.';
			return;
		}
		const saved = topic
			? myTopics.change(topic.id, fields) && { ...fields, id: topic.id }
			: myTopics.add(fields);
		if (saved) ondone(saved);
		else {
			const twin = myTopics.find(fields);
			message = twin
				? `“${twin.name}” already looks for exactly this.`
				: 'There is no room for more topics. Remove one first.';
		}
	}
</script>

<form onsubmit={save} aria-label={topic ? `Edit ${topic.name}` : 'New topic'}>
	<div class="fields">
		<div>
			<label for="{uid}-name">Name</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="{uid}-name"
				class="field"
				autocomplete="off"
				maxlength="60"
				autofocus
				bind:value={name}
			/>
		</div>
		<div>
			<label for="{uid}-words">Words to look for, separated by commas</label>
			<input id="{uid}-words" class="field" autocomplete="off" bind:value={words} />
			<p>
				A headline needs one of them. Leave this empty to look for the name itself, or for any news
				from the countries below.
			</p>
		</div>
		<div>
			<label for="{uid}-not">Words to leave out</label>
			<input id="{uid}-not" class="field" autocomplete="off" bind:value={not} />
			<p>Headlines with one of these don't count.</p>
		</div>
		<div>
			<label for="{uid}-country">Only about these countries</label>
			<select
				id="{uid}-country"
				class="field"
				value=""
				onchange={(e) => {
					const code = e.currentTarget.value;
					if (code && !countries.includes(code)) countries = [...countries, code];
					e.currentTarget.value = '';
				}}
			>
				<option value="">{countries.length > 0 ? 'Add another country' : 'Any country'}</option>
				{#each byName as c (c.code)}<option value={c.code}>{c.name}</option>{/each}
			</select>
			{#if countries.length > 0}
				<ul class="chosen">
					{#each countries as code (code)}
						<li>
							{country(code)?.name}
							<button
								type="button"
								aria-label="Remove {country(code)?.name}"
								onclick={() => (countries = countries.filter((c) => c !== code))}>Remove</button
							>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		<div class="actions">
			<button class="button save">{topic ? 'Save changes' : 'Add topic'}</button>
			<button class="button" type="button" onclick={oncancel}>Cancel</button>
		</div>
		<p role="alert">{message}</p>
	</div>

	<section aria-label="What it matches">
		{#if fields}
			<h3>
				{count(matching.length)}
				{matching.length === 1 ? 'story' : 'stories'} right now{matching.length > 0
					? `, from ${count(outlets)} ${outlets === 1 ? 'outlet' : 'outlets'}`
					: ''}
			</h3>
			<p>{describeTopic(fields)}.</p>
			<ul>
				{#each samples as s (s.id)}
					<li>{s.title} <span>{s.items[0].source}, {ago(s.lastSeen)}</span></li>
				{/each}
			</ul>
			{#if matching.length === 0 && live.ready}
				<p>
					Nothing in the last 24 hours. You can still add it: the site also searches other outlets
					for it, and new headlines appear as they arrive.
				</p>
			{/if}
		{:else}
			<h3>What it matches</h3>
			<p>Start typing to see the headlines it finds.</p>
		{/if}
	</section>
</form>

<style>
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 24px 40px;
		padding: 20px 24px;
		border-radius: var(--radius);
		background: var(--panel);
	}

	.fields {
		display: grid;
		gap: 16px;
		align-content: start;
	}

	.fields .field {
		width: 100%;
		margin-top: 6px;
	}

	p {
		margin-top: 6px;
		color: var(--ink-3);
		font-size: 13px;
	}

	[role='alert'] {
		margin: 0;
		color: var(--down);
	}

	[role='alert']:empty {
		display: none;
	}

	.actions {
		display: flex;
		gap: 8px;
	}

	.save {
		background: var(--ink);
		color: var(--bg);
	}

	.save:hover {
		background: var(--ink-2);
	}

	.chosen {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		margin-top: 8px;
	}

	.chosen button {
		margin-left: 4px;
		color: var(--ink-3);
	}

	.chosen button:hover {
		color: var(--ink);
	}

	h3 {
		font-size: 15px;
	}

	section li {
		padding: 10px 0;
		border-top: 1px solid var(--line);
	}

	section ul {
		margin-top: 12px;
	}

	section li span {
		color: var(--ink-3);
		font-size: 13px;
	}

	@media (max-width: 760px) {
		form {
			grid-template-columns: minmax(0, 1fr);
			padding: 16px;
		}
	}
</style>
