<script lang="ts">
	import { Wallboard } from '$lib/designs';
	import {
		sampleNews,
		SAMPLE_CONTRACTS,
		SAMPLE_MARKETS,
		SAMPLE_PREDICTIONS
	} from '$lib/designs/sample';

	const now = Date.now();
</script>

<svelte:head>
	<title>Wallboard design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&display=swap"
	/>
</svelte:head>

<Wallboard
	news={sampleNews(now)}
	markets={SAMPLE_MARKETS}
	predictions={SAMPLE_PREDICTIONS}
	contracts={SAMPLE_CONTRACTS}
	{now}
	sample
/>
