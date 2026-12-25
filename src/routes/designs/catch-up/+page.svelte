<script lang="ts">
	import { CatchUp } from '$lib/designs';
	import {
		sampleNews,
		SAMPLE_CONTRACTS,
		SAMPLE_MARKETS,
		SAMPLE_PREDICTIONS
	} from '$lib/designs/sample';

	const now = Date.now();
</script>

<svelte:head>
	<title>Catch-up design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400..800&display=swap"
	/>
</svelte:head>

<CatchUp
	news={sampleNews(now)}
	markets={SAMPLE_MARKETS}
	predictions={SAMPLE_PREDICTIONS}
	contracts={SAMPLE_CONTRACTS}
	{now}
	since={now - 5 * 60 * 60 * 1000}
	sample
/>
