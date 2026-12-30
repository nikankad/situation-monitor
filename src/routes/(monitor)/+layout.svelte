<script lang="ts">
	import '@fontsource-variable/instrument-sans';
	import '$lib/monitor/ui/theme.css';
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { account, HAS_ACCOUNTS } from '$lib/monitor/account.svelte';
	import { ask } from '$lib/monitor/ask/ask.svelte';
	import { returned } from '$lib/monitor/ask/login';
	import { clock } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import { notifier } from '$lib/monitor/notify.svelte';
	import AskPanel from '$lib/monitor/ui/AskPanel.svelte';
	import SearchDialog from '$lib/monitor/ui/SearchDialog.svelte';
	import SourcesDialog from '$lib/monitor/ui/SourcesDialog.svelte';
	import TopicBar from '$lib/monitor/ui/TopicBar.svelte';
	import { myTopics } from '$lib/monitor/topics.svelte';
	import { world } from '$lib/monitor/world.svelte';

	let { children }: { children: Snippet } = $props();

	const PAGES = [
		{ path: '/', name: 'Overview' },
		{ path: '/my-topics', name: 'My topics' },
		{ path: '/briefing', name: 'Briefing' },
		{ path: '/changes', name: 'What changed' },
		{ path: '/map', name: 'Map' },
		{ path: '/live', name: 'Live' },
		{ path: '/stories', name: 'Stories' },
		{ path: '/topics', name: 'Trends' },
		{ path: '/countries', name: 'Countries' },
		{ path: '/alerts', name: 'Alerts' },
		{ path: '/sea-air', name: 'Sea and air' },
		{ path: '/markets', name: 'Markets' }
	];

	let searching = $state(false);
	let showSources = $state(false);

	const here = $derived(page.url.pathname.slice(base.length).replace(/\/$/, '') || '/');
	const name = $derived(
		PAGES.find((p) => p.path === here)?.name ?? here.charAt(1).toUpperCase() + here.slice(2)
	);
	const working = $derived(world.sources.filter((s) => s.state === 'ok').length);

	onMount(() => {
		// The end of signing in to an AI service: take the code out of the address and go back
		const signIn = returned(page.url);
		if (signIn) {
			void goto(signIn.pending.from, { replaceState: true });
			void ask.finishSignIn(signIn);
		}
		const stopWorld = world.start();
		const stopAccount = account.start();
		return () => {
			stopAccount();
			stopWorld();
		};
	});
	// On a phone the menu scrolls sideways, so keep the current page's name in view
	let menu = $state<HTMLElement>();
	$effect(() => {
		menu
			?.querySelector(`[href="${base}${here}"]`)
			?.scrollIntoView({ inline: 'center', block: 'nearest' });
	});
	// Look for more headlines when a topic is added or changed
	$effect(() => {
		if (myTopics.items.length > 0) untrack(() => void myTopics.search());
	});
	$effect(() =>
		notifier.check(world.mine, Object.keys(live.feeds).length > 0 && live.stream !== 'connecting')
	);

	function onkeydown(e: KeyboardEvent) {
		const typing = (e.target as Element | null)?.closest('input, textarea, select');
		if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
			e.preventDefault();
			searching = true;
		}
	}
</script>

<svelte:window {onkeydown} />
<svelte:head>
	<title
		>{here === '/' ? '' : `${name} | `}Situation Monitor{here === '/'
			? ': the world right now'
			: ''}</title
	>
</svelte:head>

<div class="monitor">
	<div class="top">
		<header class="bar">
			<a class="brand" href="{base}/">
				<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
					<circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5" />
					<path d="M10 10V1.5A8.5 8.5 0 0 1 18.5 10Z" fill="var(--signal)" />
				</svg>
				<span>Situation Monitor</span>
			</a>
			<nav aria-label="Main" bind:this={menu}>
				{#each PAGES as p (p.path)}
					<a href="{base}{p.path}" aria-current={here === p.path ? 'page' : undefined}>{p.name}</a>
				{/each}
			</nav>
			<div class="tools">
				<button class="ask" aria-expanded={ask.open} onclick={() => (ask.open = !ask.open)}
					>Ask AI</button
				>
				{#if HAS_ACCOUNTS}
					<a
						class="account"
						href="{base}/account"
						aria-current={here === '/account' ? 'page' : undefined}
						aria-label={account.user ? 'Account' : 'Sign in'}
					>
						<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
							<circle cx="10" cy="6.5" r="3.5" fill="currentColor" />
							<path d="M3 18a7 7 0 0 1 14 0Z" fill="currentColor" />
						</svg>
						<span>{account.user ? 'Account' : 'Sign in'}</span>
					</a>
				{/if}
				<button class="search" onclick={() => (searching = true)}>Search <kbd>/</kbd></button>
				<button class="sources" onclick={() => (showSources = true)}>
					<i class:ok={working > 0} class:beat={live.stream === 'live'}></i>
					{#if live.stream === 'live' && live.updated}
						Live, {clock(live.now)}
					{:else}
						{live.updated ? `Updated ${clock(live.updated)}` : 'Loading'}
					{/if}
				</button>
			</div>
		</header>
		<TopicBar {here} />
	</div>
	<main>{@render children()}</main>
	{#if here !== '/'}
		<footer>
			<a href="{base}/about">How it works and what it can't tell you</a>
			<span>News index by <a href="https://www.gdeltproject.org/" rel="noopener">GDELT</a></span>
		</footer>
	{/if}
	<SearchDialog bind:open={searching} />
	<SourcesDialog bind:open={showSources} />
	<AskPanel {name} />
</div>

<style>
	.monitor {
		min-height: 100vh;
	}

	.top {
		position: sticky;
		top: 0;
		z-index: 10;
	}

	.bar {
		display: flex;
		align-items: center;
		gap: 20px;
		height: 56px;
		padding: 0 20px;
		border-bottom: 1px solid var(--line);
		background: var(--bg);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 15px;
		font-weight: 600;
		letter-spacing: -0.01em;
		white-space: nowrap;
	}

	a:hover {
		text-decoration: none;
	}

	nav {
		display: flex;
		align-self: stretch;
	}

	nav a {
		display: flex;
		align-items: center;
		padding: 0 9px;
		color: var(--ink-2);
		white-space: nowrap;
		box-shadow: inset 0 0 0 transparent;
	}

	nav a:hover {
		color: var(--ink);
	}

	nav a[aria-current] {
		color: var(--ink);
		box-shadow: inset 0 -2px 0 var(--ink);
	}

	.tools {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-left: auto;
		color: var(--ink-2);
		white-space: nowrap;
	}

	.tools button:hover {
		color: var(--ink);
	}

	.search {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 180px;
		height: 34px;
		padding: 0 8px 0 12px;
		border-radius: var(--radius);
		background: var(--raise);
	}

	.ask {
		height: 34px;
		padding: 0 12px;
		border-radius: var(--radius);
		background: var(--ink);
		color: var(--bg);
		font-weight: 500;
	}

	.tools .ask:hover {
		background: var(--ink-2);
		color: var(--bg);
	}

	.account {
		display: flex;
		align-items: center;
		gap: 7px;
		height: 34px;
		padding: 0 10px;
		border-radius: var(--radius);
		background: var(--raise);
	}

	.account:hover,
	.account[aria-current] {
		color: var(--ink);
	}

	kbd {
		padding: 1px 7px;
		border-radius: var(--radius);
		background: var(--line-2);
		font: inherit;
		font-size: 12px;
	}

	.sources i {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: var(--ink-3);
	}

	.sources i.ok {
		background: var(--up);
	}

	.sources i.beat {
		animation: beat 2s ease-in-out infinite;
	}

	@keyframes beat {
		50% {
			opacity: 0.35;
		}
	}

	footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 4px 24px;
		max-width: 1440px;
		margin: 0 auto;
		padding: 20px 24px 40px;
		border-top: 1px solid var(--line);
		color: var(--ink-3);
		font-size: 13px;
	}

	footer a {
		color: var(--ink-2);
	}

	@media (max-width: 1560px) {
		.bar {
			gap: 14px;
		}

		nav a {
			padding: 0 8px;
		}

		.search {
			width: auto;
			padding: 0 12px;
		}

		.search kbd {
			display: none;
		}
	}

	@media (max-width: 1400px) {
		.bar {
			padding: 0 16px;
		}

		nav {
			position: fixed;
			inset: auto 0 0;
			z-index: 10;
			gap: 0;
			height: calc(56px + env(safe-area-inset-bottom));
			padding-bottom: env(safe-area-inset-bottom);
			overflow-x: auto;
			border-top: 1px solid var(--line);
			background: var(--panel);
		}

		nav a {
			flex: 1 0 auto;
			justify-content: center;
			padding: 0 11px;
			font-size: 13px;
		}

		nav a[aria-current] {
			box-shadow: inset 0 2px 0 var(--ink);
		}

		.tools {
			gap: 12px;
		}

		footer {
			padding: 20px 16px 96px;
		}
	}

	@media print {
		.top {
			display: none;
		}
	}

	@media (max-width: 760px) {
		.account span {
			display: none;
		}

		.tools {
			gap: 8px;
		}

		.search {
			padding: 0 10px;
		}
	}

	@media (max-width: 420px) {
		.brand span {
			display: none;
		}
	}
</style>
