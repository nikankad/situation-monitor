<script lang="ts">
	import { Briefing } from '$lib/designs';
	import {
		sampleNews,
		SAMPLE_CONTRACTS,
		SAMPLE_MARKETS,
		SAMPLE_PREDICTIONS
	} from '$lib/designs/sample';

	const now = Date.now();
</script>

<svelte:head>
	<title>Briefing design preview</title>
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@400..800&display=swap"
	/>
</svelte:head>

<Briefing
	news={sampleNews(now)}
	markets={SAMPLE_MARKETS}
	predictions={SAMPLE_PREDICTIONS}
	contracts={SAMPLE_CONTRACTS}
	{now}
	sample
/>
