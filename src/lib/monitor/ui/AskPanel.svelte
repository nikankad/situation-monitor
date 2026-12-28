<!-- Ask an AI model about what the site shows, on the reader's own account. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { ask, type Looking } from '../ask/ask.svelte';
	import { PROVIDERS, type ProviderId } from '../ask/providers';
	import { parseReply, type Piece } from '../ask/reply';
	import { country } from '../countries';
	import { matchSituation, nameOf } from '../situations';
	import { world } from '../world.svelte';

	let { name }: { name: string } = $props();

	const KEYED: ProviderId[] = ['claude', 'gemini'];

	let question = $state('');
	let field = $state<HTMLTextAreaElement>();
	let list = $state<HTMLElement>();
	let remember = $state(false);
	let choice = $state<ProviderId | null>(null);
	let key = $state('');

	const chosen = $derived(country(page.url.searchParams.get('country')));
	const situation = $derived(
		page.url.pathname.endsWith('/situation')
			? matchSituation(page.url.searchParams.get('id') ?? '', world.situations)
			: null
	);
	const looking: Looking = $derived({
		page: situation?.name ?? chosen?.name ?? name,
		countries: situation?.countries ?? (chosen ? [chosen.code] : [])
	});
	const groups = $derived([...new Set(ask.models.map((m) => m.group))]);
	const model = $derived(ask.models.find((m) => m.id === ask.model));
	/** A question sends about 12,000 tokens and gets about 1,000 back. */
	const cost = $derived(model?.price ? 12_000 * model.price[0] + 1_000 * model.price[1] : null);

	const ideas = $derived.by(() => {
		if (chosen) {
			const at = nameOf([chosen.code], true);
			return [
				`What is happening in ${at}?`,
				`Why does ${at} have its watch level?`,
				`How does this week in ${at} compare with last week?`
			];
		}
		if (situation) {
			return [
				'What happened here in the last 24 hours?',
				'What does each side say?',
				'What would show this getting better or worse?'
			];
		}
		const [first] = world.situations;
		return [
			'What matters most in the world today?',
			...(first ? [`What is new in ${nameOf(first.countries.slice(0, 3), true)}?`] : []),
			'Which countries got worse this week, and why?',
			'What could affect oil and shipping right now?'
		];
	});

	$effect(() => {
		if (ask.open) void ask.restore();
	});
	$effect(() => {
		if (ask.open && ask.account) field?.focus();
	});
	// Follow the answer as it is written, unless the reader has scrolled up
	let following = true;
	$effect(() => {
		void ask.messages.at(-1)?.text;
		void ask.messages.length;
		if (list && following) list.scrollTop = list.scrollHeight;
	});

	function send(text: string) {
		following = true;
		question = '';
		void ask.send(text, looking);
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			if (!ask.busy) send(question);
		}
	}

	async function connect(e: SubmitEvent) {
		e.preventDefault();
		if (!choice) return;
		await ask.connect(choice, key, remember);
		if (ask.account) key = '';
	}

	const ENDINGS = {
		cut: 'The answer reached its length limit.',
		declined: 'The model declined to answer this. Try other words or another model.',
		stopped: 'Stopped.',
		failed: 'No complete answer.',
		done: ''
	};
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && ask.open && !document.querySelector('dialog[open]')) ask.open = false;
	}}
/>

{#snippet drawn(pieces: Piece[])}
	{#each pieces as piece, i (i)}{#if 'ref' in piece}<a
				class="ref"
				href={piece.ref.link}
				title={piece.ref.title}
				target="_blank"
				rel="noopener noreferrer">{piece.ref.source}</a
			>{:else if piece.bold}<b>{piece.text}</b>{:else}{piece.text}{/if}{/each}
{/snippet}

{#if ask.open}
	<aside aria-label="Ask AI">
		<header>
			<h2>Ask AI</h2>
			{#if ask.messages.length > 0}
				<button onclick={() => ask.clear()}>New chat</button>
			{/if}
			<button onclick={() => (ask.open = false)}>Close</button>
		</header>

		<div
			class="body"
			bind:this={list}
			onscroll={() =>
				(following = !!list && list.scrollHeight - list.scrollTop - list.clientHeight < 60)}
		>
			{#each ask.messages as message, i (i)}
				{#if message.role === 'user'}
					<p class="question">{message.text}</p>
				{:else}
					<div class="answer" aria-busy={!message.ending}>
						{#each parseReply(message.text, ask.refs) as block, b (b)}
							{#if block.kind === 'heading'}
								<h3>{@render drawn(block.lines[0])}</h3>
							{:else if block.kind === 'text'}
								<p>{@render drawn(block.lines[0])}</p>
							{:else}
								<svelte:element this={block.kind === 'bullets' ? 'ul' : 'ol'}>
									{#each block.lines as line, l (l)}<li>{@render drawn(line)}</li>{/each}
								</svelte:element>
							{/if}
						{/each}
						{#if !message.ending && !message.text}
							<p class="quiet">Reading the reports…</p>
						{:else if message.ending && ENDINGS[message.ending]}
							<p class="quiet">{ENDINGS[message.ending]}</p>
						{/if}
					</div>
				{/if}
			{/each}

			{#if !ask.account}
				{#if ask.busy}
					<p class="quiet">Connecting…</p>
				{:else}
					<div class="connect">
						<p>
							Ask about anything on this site, such as what is behind a rise in violence or how two
							stories connect. Answers link to the reports they rest on.
						</p>
						<p>It runs on your own AI account, so connect one first.</p>
						<button
							class="button main"
							onclick={() => ask.signIn(`${location.origin}${base}/`, remember)}
						>
							Sign in with OpenRouter
						</button>
						<p class="note">
							One account for Claude, ChatGPT, Gemini and free models. Making one is free. {PROVIDERS
								.openrouter.note}
						</p>
						<h3>Or use your own key</h3>
						<div class="keys">
							{#each KEYED as id (id)}
								<button
									class="button"
									aria-pressed={choice === id}
									onclick={() => {
										choice = choice === id ? null : id;
										key = '';
									}}>{PROVIDERS[id].name}</button
								>
							{/each}
						</div>
						{#if choice}
							{@const provider = PROVIDERS[choice]}
							<form onsubmit={connect}>
								<input
									class="field"
									type="password"
									aria-label="{provider.name} API key"
									placeholder={provider.keyExample}
									autocomplete="off"
									spellcheck="false"
									required
									bind:value={key}
								/>
								<button class="button">Connect</button>
							</form>
							<p class="note">
								<a href={provider.keyPage} target="_blank" rel="noopener noreferrer">Get a key</a>.
								{provider.note}
							</p>
						{/if}
						<label class="remember">
							<input type="checkbox" bind:checked={remember} />
							Stay connected on this device
						</label>
						<p class="note">
							Your sign-in stays in this browser and is sent only to the service you choose. Leave
							the box empty on a shared computer.
						</p>
					</div>
				{/if}
			{:else if ask.messages.length === 0}
				<p class="hello">
					Ask about anything on this site. Answers link to the reports they rest on.
				</p>
				<ul class="ideas">
					{#each ideas as idea (idea)}
						<li><button class="button" onclick={() => send(idea)}>{idea}</button></li>
					{/each}
				</ul>
			{/if}
			{#if ask.error}<p class="error" role="alert">{ask.error}</p>{/if}
		</div>

		{#if ask.account}
			<footer>
				<form
					onsubmit={(e) => {
						e.preventDefault();
						if (ask.busy) ask.stop();
						else send(question);
					}}
				>
					<textarea
						class="field"
						rows="2"
						aria-label="Your question"
						placeholder="Ask about {looking.countries.length > 0
							? looking.page
							: 'what is happening'}"
						bind:this={field}
						bind:value={question}
						{onkeydown}
					></textarea>
					<button class="button main" disabled={!ask.busy && !question.trim()}
						>{ask.busy ? 'Stop' : 'Ask'}</button
					>
				</form>
				<div class="account">
					<select
						class="field"
						aria-label="AI model"
						value={ask.model}
						onchange={(e) => ask.choose(e.currentTarget.value)}
					>
						{#each groups as group (group)}
							<optgroup label={group}>
								{#each ask.models.filter((m) => m.group === group) as m (m.id)}
									<option value={m.id}>{m.name}</option>
								{/each}
							</optgroup>
						{/each}
					</select>
					{#if cost !== null}
						<span
							>{cost === 0
								? 'Free'
								: cost < 0.01
									? 'Under 1¢ a question'
									: `About ${Math.round(cost * 100)}¢ a question`}</span
						>
					{/if}
					<button onclick={() => ask.disconnect()}>Disconnect</button>
				</div>
				<p class="note">AI can be wrong. Check the reports it links to.</p>
			</footer>
		{/if}
	</aside>
{/if}

<style>
	aside {
		position: fixed;
		inset: 56px 0 0 auto;
		z-index: 20;
		display: flex;
		flex-direction: column;
		width: min(460px, 100vw);
		border-left: 1px solid var(--line-2);
		background: var(--panel);
		box-shadow: -16px 0 40px rgb(4 6 9 / 45%);
	}

	header {
		display: flex;
		align-items: center;
		gap: 18px;
		padding: 14px 20px;
		border-bottom: 1px solid var(--line);
	}

	header h2 {
		margin-right: auto;
		font-size: 17px;
	}

	header button,
	.account button {
		color: var(--ink-2);
	}

	header button:hover,
	.account button:hover {
		color: var(--ink);
	}

	.body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 18px 20px;
		font-size: 15px;
		line-height: 1.55;
		overflow-wrap: anywhere;
	}

	.question {
		width: fit-content;
		max-width: 88%;
		margin: 0 0 14px auto;
		padding: 8px 14px;
		border-radius: 14px;
		background: var(--line);
		white-space: pre-wrap;
	}

	.answer {
		margin-bottom: 26px;
	}

	.answer > :global(* + *) {
		margin-top: 10px;
	}

	.answer ul,
	.answer ol {
		padding-left: 20px;
	}

	.answer ul {
		list-style: disc;
	}

	.answer ol {
		list-style: decimal;
	}

	.answer li + li {
		margin-top: 6px;
	}

	b,
	h3 {
		font-weight: 600;
	}

	.ref {
		margin-left: 5px;
		padding: 1px 6px;
		border-radius: 5px;
		background: var(--raise);
		color: var(--accent);
		font-size: 12px;
		white-space: nowrap;
	}

	.quiet {
		color: var(--ink-2);
	}

	.connect > * + * {
		margin-top: 12px;
	}

	.connect h3 {
		margin-top: 24px;
	}

	.main {
		justify-content: center;
		border-color: var(--ink);
		background: var(--ink);
		color: var(--bg);
		font-weight: 500;
	}

	.main:hover {
		background: var(--ink-2);
	}

	.main:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.connect .main {
		width: 100%;
		height: 42px;
	}

	.keys,
	form {
		display: flex;
		gap: 8px;
	}

	form .field {
		flex: 1;
		min-width: 0;
	}

	.note {
		color: var(--ink-3);
		font-size: 13px;
		line-height: 1.45;
	}

	.note a {
		color: var(--accent);
	}

	.remember {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 20px;
	}

	.ideas {
		display: flex;
		flex-direction: column;
		align-items: start;
		gap: 8px;
		margin-top: 16px;
	}

	.ideas .button {
		height: auto;
		min-height: 36px;
		padding: 7px 14px;
		text-align: left;
		white-space: normal;
	}

	.error {
		margin-top: 14px;
		color: var(--down);
	}

	footer {
		padding: 14px 20px calc(12px + env(safe-area-inset-bottom));
		border-top: 1px solid var(--line);
	}

	textarea.field {
		height: auto;
		padding: 8px 12px;
		resize: none;
		background: var(--bg);
		font-size: 16px;
		line-height: 1.4;
	}

	footer .main {
		align-self: end;
	}

	.account {
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 10px 0 6px;
		color: var(--ink-3);
		font-size: 13px;
	}

	.account select {
		flex: 0 1 190px;
		min-width: 0;
		height: 32px;
		padding: 0 8px;
	}

	.account span {
		white-space: nowrap;
	}

	.account button {
		margin-left: auto;
	}

	@media (max-width: 760px) {
		aside {
			inset: 0;
			width: 100%;
			border: 0;
		}
	}

	@media print {
		aside {
			display: none;
		}
	}
</style>
