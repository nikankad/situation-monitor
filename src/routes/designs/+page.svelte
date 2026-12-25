<script lang="ts">
	import { base } from '$app/paths';

	const designs = [
		{ path: 'briefing', name: 'A. Briefing', about: 'A ranked reading page' },
		{ path: 'console', name: 'B. Console', about: 'One screen built around the map' },
		{ path: 'topics', name: 'C. Topic board', about: 'A table of topics by hour' },
		{
			path: 'day',
			name: 'D. Day curve',
			about: 'The last 24 hours as waves, in the order they peaked'
		},
		{
			path: 'catch-up',
			name: 'E. Catch-up',
			about: 'What changed since your last visit, for a phone'
		},
		{ path: 'wall', name: 'F. Wallboard', about: 'Readable from across the room' },
		{ path: 'outlets', name: 'G. Coverage', about: 'Which outlets carry each story' }
	];
</script>

<svelte:head>
	<title>Design previews</title>
</svelte:head>

<main>
	<h1>Design previews</h1>
	<ul>
		{#each designs as d (d.path)}
			<li><a href="{base}/designs/{d.path}">{d.name}</a> {d.about}</li>
		{/each}
	</ul>
</main>

<style>
	main {
		padding: 32px;
		font-size: 16px;
		line-height: 2;
	}

	h1 {
		font-size: 20px;
	}

	ul {
		padding: 0;
		list-style: none;
	}

	a {
		text-decoration: underline;
	}
</style>
