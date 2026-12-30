<!-- Signing in, what the For you order goes by, and everything the account keeps. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { account, HAS_ACCOUNTS } from '$lib/monitor/account.svelte';
	import { count } from '$lib/monitor/derive';
	import { preferences } from '$lib/monitor/preferences.svelte';
	import { subjectName } from '$lib/monitor/profile';
	import { myTopics } from '$lib/monitor/topics.svelte';

	const PROBLEMS: Record<string, string> = {
		google: 'Signing in with Google did not finish. Try again.',
		taken: 'That Google account already opens another account here.'
	};

	let name = $state('');
	let creating = $state(false);
	let busy = $state(false);
	let deleting = $state(false);
	let message = $state('');

	onMount(() => {
		message = PROBLEMS[page.url.searchParams.get('problem') ?? ''] ?? '';
	});

	async function attempt(action: () => Promise<void>, done = '') {
		busy = true;
		message = '';
		try {
			await action();
			message = done;
			creating = deleting = false;
		} catch (e) {
			message = e instanceof Error ? e.message : 'That did not work. Try again.';
		}
		busy = false;
	}

	function download() {
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([account.copy()], { type: 'application/json' }));
		link.download = 'situation-monitor-account.json';
		link.click();
		URL.revokeObjectURL(link.href);
	}

	const taste = $derived(Object.entries(preferences.current.taste));
	const more = $derived(taste.filter(([, much]) => much > 0).map(([s]) => s));
	const less = $derived(taste.filter(([, much]) => much < 0).map(([s]) => s));
	const hidden = $derived(Object.keys(preferences.current.hidden));
	const learned = $derived(
		Object.entries(preferences.current.opened)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 12)
	);
	const user = $derived(account.user);
</script>

<div class="page">
	{#if HAS_ACCOUNTS}
		<section aria-label="Account">
			{#if user}
				<h1>{user.name}</h1>
				<p class="lede">
					{account.saving === 'failed'
						? 'Your last changes are not saved yet. The site keeps trying.'
						: account.saving === 'waiting'
							? 'Saving…'
							: 'Your topics and settings are saved, and the same wherever you sign in.'}
				</p>
				{#if message}<p class="message" role="status">{message}</p>{/if}

				<h2>Ways to sign in</h2>
				<ul class="ways">
					<li>
						<span
							>{user.passkeys === 0
								? 'No passkey'
								: `${user.passkeys} ${user.passkeys === 1 ? 'passkey' : 'passkeys'}`}</span
						>
						<button
							class="button"
							disabled={busy}
							onclick={() => attempt(() => account.passkey(true), 'Passkey added.')}
							>Add a passkey</button
						>
					</li>
					{#if account.google || user.google}
						<li>
							<span>{user.google ? 'Google is connected' : 'Google is not connected'}</span>
							{#if !user.google}
								<a class="button" href="{base}/api/google/start" data-sveltekit-reload>
									Connect Google
								</a>
							{/if}
						</li>
					{/if}
				</ul>
				{#if user.passkeys + (user.google ? 1 : 0) < 2}
					<p class="hint">
						You have one way in. If you lose it, nobody can open this account for you, so add a
						second.
					</p>
				{/if}
			{:else}
				<h1>Sign in</h1>
				<p class="lede">
					Keep your topics and settings the same on every device. The site works without an account
					too.
				</p>
				{#if message}<p class="message" role="status">{message}</p>{/if}
				{#if account.state === 'down'}
					<p class="message" role="status">
						Accounts are not answering right now. Everything still works in this browser.
						<button class="link" onclick={() => account.load()}>Try again</button>
					</p>
				{:else}
					<div class="buttons">
						{#if account.google}
							<a class="button main" href="{base}/api/google/start" data-sveltekit-reload>
								Continue with Google
							</a>
						{/if}
						<button
							class="button"
							class:main={!account.google}
							disabled={busy || account.state !== 'ready'}
							onclick={() => attempt(() => account.passkey(false))}>Sign in with a passkey</button
						>
						<button
							class="button"
							disabled={busy || account.state !== 'ready'}
							aria-expanded={creating}
							onclick={() => (creating = !creating)}>Create an account</button
						>
					</div>
					{#if creating}
						<form
							onsubmit={(e) => {
								e.preventDefault();
								void attempt(() => account.passkey(true, name));
							}}
						>
							<label for="name">What should we call you?</label>
							<!-- svelte-ignore a11y_autofocus -->
							<input
								class="field"
								id="name"
								maxlength="60"
								autocomplete="nickname"
								autofocus
								bind:value={name}
							/>
							<button class="button main" disabled={busy}>Create with a passkey</button>
							<p class="hint">
								A passkey is your fingerprint, face or screen lock instead of a password. Your
								phone, computer or password manager keeps it.
							</p>
						</form>
					{/if}
					<p class="hint">
						We keep the name you choose, your topics and your settings. We don't ask for your email
						address. <a href="{base}/about#accounts">What an account keeps</a>
					</p>
				{/if}
			{/if}
		</section>
	{/if}

	<section id="for-you" aria-label="For you">
		<svelte:element this={HAS_ACCOUNTS ? 'h2' : 'h1'}>What For you goes by</svelte:element>
		<p class="lede">
			For you puts stories in your own order, and each one says why it is there. Every other list
			stays the same for everyone.
		</p>
		<h3>Your topics</h3>
		<p>
			{myTopics.items.length > 0 ? myTopics.items.map((t) => t.name).join(', ') : 'None yet'}.
			<a href="{base}/my-topics">{myTopics.items.length > 0 ? 'Edit topics' : 'Add a topic'}</a>
		</p>

		{#snippet chips(list: string[], label: string, remove: (s: string) => void)}
			<div class="buttons">
				{#each list as item (item)}
					<button
						class="button"
						aria-label="{label} {subjectName(item) ?? item}: remove"
						onclick={() => remove(item)}
						>{subjectName(item) ?? item} <span aria-hidden="true">×</span></button
					>
				{/each}
			</div>
		{/snippet}
		{#if more.length > 0}
			<h3>More of</h3>
			{@render chips(more, 'More of', (s) => preferences.forget(s))}
		{/if}
		{#if less.length > 0}
			<h3>Less of</h3>
			{@render chips(less, 'Less of', (s) => preferences.forget(s))}
		{/if}
		{#if hidden.length > 0}
			<h3>Outlets you hid</h3>
			{@render chips(hidden, 'Hidden:', (s) => preferences.show(s))}
		{/if}
		{#if taste.length + hidden.length === 0}
			<p class="hint">
				To change this, choose “More or less like this” under a story in the
				<a href="{base}/">For you list</a>.
			</p>
		{/if}

		<h3>Learning from what you open</h3>
		<label class="check">
			<input
				type="checkbox"
				checked={preferences.current.learn}
				onchange={(e) => (preferences.learn = e.currentTarget.checked)}
			/>
			Count which countries and kinds of news I open
		</label>
		<p class="hint">
			Off unless you turn it on. Only the counts are kept, never which stories. Turning it off
			deletes them.
		</p>
		{#if learned.length > 0}
			<p>
				So far: {learned.map(([s, n]) => `${subjectName(s)} ${count(n)}`).join(', ')}
			</p>
		{/if}
	</section>

	{#if user}
		<section aria-label="Your data">
			<h2>Your data</h2>
			<div class="buttons">
				<button class="button" onclick={download}>Download a copy</button>
				<button class="button" disabled={busy} onclick={() => attempt(() => account.signOut())}
					>Sign out</button
				>
				<button class="button" disabled={busy} onclick={() => attempt(() => account.signOut(true))}
					>Sign out on every device</button
				>
				<button class="button" aria-expanded={deleting} onclick={() => (deleting = !deleting)}
					>Delete account</button
				>
			</div>
			<p class="hint">
				Signing out takes your topics and settings out of this browser. They stay in your account.
			</p>
			{#if deleting}
				<div class="confirm">
					<p>
						This deletes your account, topics and settings for good, on every device. Download a
						copy first if you want to keep them.
					</p>
					<button
						class="button danger"
						disabled={busy}
						onclick={() => attempt(() => account.remove(), 'Your account is deleted.')}
						>Delete my account now</button
					>
					<button class="button" onclick={() => (deleting = false)}>Keep it</button>
				</div>
			{/if}
		</section>
	{/if}
</div>

<style>
	.page {
		max-width: 720px;
	}

	section + section {
		margin-top: 36px;
		padding-top: 28px;
		border-top: 1px solid var(--line);
	}

	h2 {
		font-size: 18px;
	}

	section > h2:not(:first-child),
	h3 {
		margin-top: 22px;
	}

	h3 {
		margin-bottom: 6px;
		font-size: 14px;
	}

	.lede {
		margin-top: 6px;
		color: var(--ink-2);
	}

	.hint {
		margin-top: 10px;
		color: var(--ink-3);
		font-size: 13px;
	}

	a:not(.button),
	.link {
		color: var(--accent);
	}

	.message {
		margin-top: 14px;
		padding: 10px 14px;
		border-radius: var(--radius);
		background: var(--raise);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.lede + .buttons,
	.message + .buttons,
	h2 + .buttons {
		margin-top: 16px;
	}

	.main {
		background: var(--ink);
		color: var(--bg);
	}

	.main:hover {
		background: var(--ink-2);
	}

	.button:disabled {
		opacity: 0.5;
		cursor: default;
	}

	form {
		display: grid;
		gap: 8px;
		justify-items: start;
		margin-top: 20px;
		padding: 18px;
		border-radius: var(--radius);
		background: var(--panel);
	}

	form .field {
		width: min(320px, 100%);
	}

	.ways {
		margin-top: 8px;
	}

	.ways li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
	}

	.check {
		display: flex;
		align-items: center;
		gap: 9px;
	}

	.check input {
		width: 16px;
		height: 16px;
		margin: 0;
		accent-color: var(--accent);
	}

	.confirm {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 14px;
		padding: 16px;
		border-radius: var(--radius);
		background: var(--panel);
	}

	.confirm p {
		flex-basis: 100%;
	}

	.danger {
		background: var(--signal);
		color: var(--bg);
	}

	.danger:hover {
		background: var(--down);
	}
</style>
