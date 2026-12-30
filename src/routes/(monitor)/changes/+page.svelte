<!-- What moved: levels, violence, advice, sanctions, shipping and attention. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import type { ChangeKind } from '$lib/archive/types';
	import { archive } from '$lib/monitor/archive.svelte';
	import { attentionShifts, byDay, CHANGE_KINDS, dayName, stillWorse } from '$lib/monitor/changes';
	import { country } from '$lib/monitor/countries';
	import { ago } from '$lib/monitor/derive';
	import { live } from '$lib/monitor/live.svelte';
	import ChangeItem from '$lib/monitor/ui/ChangeItem.svelte';
	import { world } from '$lib/monitor/world.svelte';

	const DAY = 24 * 60 * 60 * 1000;
	const PERIODS = { visit: 'Last visit', day: '24 hours', week: '7 days', month: '30 days' };
	type Period = keyof typeof PERIODS;

	let period = $state<Period>('week');
	let kind = $state<ChangeKind | null>(null);

	const from = $derived(
		period === 'visit'
			? (world.since ?? live.now - DAY)
			: live.now - (period === 'day' ? 1 : period === 'week' ? 7 : 30) * DAY
	);
	const inPeriod = $derived(
		archive.changes.filter(
			(c) => c.time > from && world.relevant(`${c.title} ${c.detail ?? ''}`, c.countries)
		)
	);
	const shown = $derived(inPeriod.filter((c) => !kind || c.kind === kind));
	const days = $derived(byDay(shown, live.now));
	const kinds = $derived(
		(Object.keys(CHANGE_KINDS) as ChangeKind[])
			.map((k) => ({ k, n: inPeriod.filter((c) => c.kind === k).length }))
			.filter(({ k, n }) => n > 0 || k === kind)
	);
	const worse = $derived(inPeriod.filter((c) => c.worse === true).length);
	const better = $derived(inPeriod.filter((c) => c.worse === false).length);
	const worsened = $derived(stillWorse(inPeriod));
	/** Shares of all the news, so not for a few topics */
	const shifts = $derived(
		world.focused ? { gaining: [], losing: [] } : attentionShifts(world.stories, archive.days)
	);
	const newStories = $derived(
		period === 'visit' ? world.latest.filter((s) => world.isNew(s)).slice(0, 8) : []
	);

	const open = (code: string) => void goto(`${base}/?country=${code}`);
	const share = (n: number) => `${n < 1 && n > 0 ? 'under 1' : Math.round(n)}%`;
</script>

<div class="page">
	<div class="page-head">
		<div>
			<h1>What changed</h1>
			<p>
				{#if archive.changes.length > 0}
					{worse}
					{worse === 1 ? 'change' : 'changes'} for the worse and {better} for the better
					{period === 'visit' && world.since
						? `since your last visit, ${ago(world.since)}`
						: `in the last ${period === 'visit' ? PERIODS.day : PERIODS[period]}`}.
				{:else}
					{archive.state === 'waiting'
						? 'Loading…'
						: 'The list of changes is not available right now.'}
				{/if}
			</p>
		</div>
		<div class="segments" role="group" aria-label="Period">
			{#each Object.entries(PERIODS) as [key, name] (key)}
				{#if key !== 'visit' || world.since}
					<button aria-pressed={period === key} onclick={() => (period = key as Period)}
						>{name}</button
					>
				{/if}
			{/each}
		</div>
	</div>

	<div class="kinds" role="group" aria-label="Kind of change">
		<button class="button" aria-pressed={kind === null} onclick={() => (kind = null)}
			>All {inPeriod.length}</button
		>
		{#each kinds as { k, n } (k)}
			<button
				class="button"
				aria-pressed={kind === k}
				onclick={() => (kind = kind === k ? null : k)}>{CHANGE_KINDS[k]} {n}</button
			>
		{/each}
	</div>

	<div class="columns">
		<div>
			{#each days as d (d.day)}
				<section aria-label={d.day}>
					<h2>{d.day}</h2>
					{#each d.changes as change (change.id)}
						<ChangeItem {change} oncountry={open} />
					{/each}
				</section>
			{:else}
				<p class="empty">
					{world.focused
						? `Nothing about ${world.focusName} has changed in this period.`
						: 'Nothing has changed in this period.'}
				</p>
			{/each}
			{#if archive.changesSince}
				<p class="note">
					Watch levels and UK travel advice have been compared since {new Date(
						archive.changesSince
					).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. A
					level counts as changed once it has held for three hours.
				</p>
			{/if}
		</div>

		<aside>
			{#if newStories.length > 0}
				<section aria-label="New stories">
					<h2>New stories since your last visit</h2>
					<ul>
						{#each newStories as s (s.id)}
							<li class="line">
								<a href={s.items[0].link} target="_blank" rel="noopener noreferrer">{s.title}</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
			{#if worsened.length > 0}
				<section aria-label="Got worse and has not eased">
					<h2>Got worse and has not eased</h2>
					<ul>
						{#each worsened.slice(0, 14) as w (w.code)}
							<li class="line">
								<button onclick={() => open(w.code)}>{country(w.code)?.name}</button>
								<span class="marks">{dayName(w.change.time, live.now)}</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
			{#each [['Gaining attention', shifts.gaining], ['Fading from the news', shifts.losing]] as const as [title, list] (title)}
				{#if list.length > 0}
					<section aria-label={title}>
						<h2>{title}</h2>
						<p class="note">Share of the main stories, today and on an average day last week.</p>
						<ul>
							{#each list as s (s.code)}
								<li class="line">
									<button onclick={() => open(s.code)}>{country(s.code)?.name}</button>
									<span class="marks">{share(s.now)}, was {share(s.before)}</span>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
			{/each}
		</aside>
	</div>
</div>

<style>
	.kinds {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 28px;
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 340px;
		gap: 32px 64px;
	}

	section + section {
		margin-top: 32px;
	}

	h2 {
		padding-bottom: 8px;
		border-bottom: 1px solid var(--line);
		font-size: 17px;
	}

	.line {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
	}

	.line button {
		text-align: left;
	}

	.line button:hover {
		text-decoration: underline;
	}

	.marks {
		display: flex;
		gap: 10px;
		color: var(--ink-3);
		white-space: nowrap;
	}

	.note {
		margin-top: 10px;
		color: var(--ink-3);
		font-size: 13px;
	}

	@media (max-width: 900px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
