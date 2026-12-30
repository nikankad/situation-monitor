<!-- Search over countries, topics and stories. Opens with "/" or Ctrl+K. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { COUNTRIES } from '../countries';
	import { cleanTopic } from '../topics';
	import { myTopics } from '../topics.svelte';
	import { world } from '../world.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let dialog = $state<HTMLDialogElement>();
	let query = $state('');
	let active = $state(0);

	interface Result {
		id: string;
		kind: string;
		title: string;
		go: () => void;
	}

	const results = $derived.by((): Result[] => {
		const q = query.trim().toLowerCase();
		const to = (path: string) => () => void goto(`${base}${path}`);
		if (!q) {
			return world.rows.slice(0, 6).map((r) => ({
				id: r.code,
				kind: 'Country',
				title: r.name,
				go: to(`/?country=${r.code}`)
			}));
		}
		const starts = (text: string) =>
			text
				.toLowerCase()
				.split(/[\s-]+/)
				.some((w) => w.startsWith(q));
		const full = (text: string) => text.toLowerCase().startsWith(q);
		const show = (id: string) => () => {
			myTopics.showOnly(id);
			void goto(`${base}/`);
		};
		const wanted = cleanTopic({ name: query });
		return [
			...myTopics.items
				.filter((t) => starts(t.name))
				.slice(0, 4)
				.map((t) => ({ id: t.id, kind: 'Your topic', title: t.name, go: show(t.id) })),
			...COUNTRIES.filter((c) => full(c.name) || starts(c.name) || starts(c.capital))
				.sort((a, b) => Number(full(b.name)) - Number(full(a.name)))
				.slice(0, 5)
				.map((c) => ({
					id: c.code,
					kind: 'Country',
					title: c.name,
					go: to(`/?country=${c.code}`)
				})),
			...world.topics
				.filter((t) => starts(t.name))
				.slice(0, 3)
				.map((t) => ({
					id: t.id,
					kind: 'Topic',
					title: t.name,
					go: to(`/topics?topic=${encodeURIComponent(t.id)}`)
				})),
			...world.allStories
				.filter((s) => ` ${s.title.toLowerCase()}`.includes(` ${q}`))
				.slice(0, 6)
				.map((s) => ({
					id: s.id,
					kind: 'Story',
					title: s.title,
					go: () => void window.open(s.items[0].link, '_blank', 'noopener')
				})),
			...(wanted && !myTopics.find(wanted)
				? [
						{
							id: 'new',
							kind: 'New topic',
							title: `Follow “${wanted.name}”`,
							go: () => {
								myTopics.add(wanted);
								void goto(`${base}/my-topics`);
							}
						}
					]
				: [])
		];
	});

	$effect(() => {
		if (open && dialog && !dialog.open) {
			query = '';
			active = 0;
			dialog.showModal();
		} else if (!open && dialog?.open) dialog.close();
	});

	/** The event comes a moment after closing, when the search may already be open again. */
	function closed() {
		if (!dialog?.open) open = false;
	}

	function choose(result: Result | undefined) {
		if (!result) return;
		open = false;
		result.go();
	}

	function onkey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			// A search field would otherwise only clear its text
			e.preventDefault();
			open = false;
		} else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const step = e.key === 'ArrowDown' ? 1 : -1;
			active = (active + step + results.length) % Math.max(1, results.length);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			choose(results[active]);
		}
	}
</script>

<dialog
	bind:this={dialog}
	aria-label="Search"
	onclose={closed}
	onclick={(e) => e.target === dialog && (open = false)}
>
	<div class="box">
		<input
			type="search"
			placeholder="Search countries, topics and stories"
			aria-label="Search countries, topics and stories"
			role="combobox"
			aria-expanded="true"
			aria-controls="search-results"
			aria-activedescendant={results[active] ? `result-${active}` : undefined}
			bind:value={query}
			oninput={() => (active = 0)}
			onkeydown={onkey}
		/>
		<ul id="search-results" role="listbox" aria-label="Results">
			{#each results as result, i (`${result.kind}-${result.id}`)}
				<!-- Keys are handled on the input, which keeps focus -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="result-{i}"
					role="option"
					aria-selected={i === active}
					onclick={() => choose(result)}
					onpointermove={() => (active = i)}
				>
					<span>{result.title}</span>
					<span class="kind">{result.kind}</span>
				</li>
			{:else}
				<li class="none">Nothing matches “{query}”.</li>
			{/each}
		</ul>
	</div>
</dialog>

<style>
	dialog {
		width: min(600px, calc(100vw - 32px));
		margin: 12vh auto auto;
		padding: 0;
		border: 1px solid var(--line-2);
		border-radius: var(--radius);
		background: var(--panel);
		color: var(--ink);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 75%);
	}

	input {
		width: 100%;
		height: 56px;
		padding: 0 18px;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		font-size: 17px;
	}

	input:focus-visible {
		outline: none;
	}

	ul {
		max-height: 50vh;
		overflow-y: auto;
		padding: 8px;
	}

	li {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 9px 10px;
		border-radius: var(--radius);
		cursor: pointer;
	}

	li[aria-selected='true'] {
		background: var(--raise);
	}

	.kind,
	.none {
		color: var(--ink-3);
	}

	.none {
		cursor: default;
	}
</style>
