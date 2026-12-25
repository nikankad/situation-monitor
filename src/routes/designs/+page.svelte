<script lang="ts">
	import { base } from '$app/paths';

	const designs = [
		{ path: 'briefing', name: 'A. Briefing', about: 'A ranked reading page' },
		{ path: 'console', name: 'B. Console', about: 'One screen built around the map' },
		{ path: 'topics', name: 'C. Topic board', about: 'A table of topics by hour' }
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
