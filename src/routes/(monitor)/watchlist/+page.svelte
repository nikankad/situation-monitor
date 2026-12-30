<!-- The watchlist became My topics. Old links and bookmarks go there. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { onMount } from 'svelte';

	onMount(() => void goto(`${base}/my-topics`, { replaceState: true }));
</script>

<div class="page">
	<h1>My topics</h1>
	<p><a href="{base}/my-topics">The watchlist is now called My topics</a></p>
</div>
