import type { Handle } from '@sveltejs/kit';

/** Pages are files. Only /api runs code, and only for requests from this site's own pages. */
export const handle: Handle = async ({ event, resolve }) => {
	const { url, request } = event;
	if (!event.route.id?.startsWith('/api/')) return resolve(event);
	const changes = request.method !== 'GET' && request.method !== 'HEAD';
	if (changes && request.headers.get('origin') !== url.origin) {
		return new Response('Not from this site', { status: 403 });
	}
	const response = await resolve(event);
	response.headers.set('cache-control', 'no-store');
	return response;
};
