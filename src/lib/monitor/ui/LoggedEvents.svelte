<!-- Events from Wikipedia's daily log, with the outlets it cites. -->
<script lang="ts">
	import type { LoggedEvent } from '../daylog';

	let { events }: { events: LoggedEvent[] } = $props();

	const dayName = (day: number) =>
		new Date(day).toLocaleDateString('en-GB', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone: 'UTC'
		});
</script>

<ol>
	{#each events as event, i (event.id)}
		{#if i === 0 || events[i - 1].day !== event.day}
			<li class="day"><h3>{dayName(event.day)}</h3></li>
		{/if}
		<li>
			<p>{event.text}</p>
			<p class="meta">
				<span>{event.topic || event.category}</span>
				{#each event.sources.slice(0, 3) as source (source.url)}
					<a href={source.url} target="_blank" rel="noopener noreferrer">{source.name}</a>
				{/each}
			</p>
		</li>
	{/each}
</ol>
<p class="credit">
	From <a
		href="https://en.wikipedia.org/wiki/Portal:Current_events"
		target="_blank"
		rel="noopener noreferrer">Wikipedia current events</a
	>, CC BY-SA 4.0
</p>

<style>
	li {
		padding: 12px 0;
		border-bottom: 1px solid var(--line);
	}

	.day {
		padding: 16px 0 6px;
		border: 0;
	}

	h3 {
		font-size: 13px;
		color: var(--ink-2);
	}

	.meta {
		margin-top: 4px;
	}

	.meta a,
	.credit a {
		color: var(--accent);
	}

	.credit {
		padding-top: 12px;
		color: var(--ink-3);
		font-size: 13px;
	}
</style>
