/** Reads the server-sent events that AI services answer with. */

/** The text to show the reader when a service says no. */
export class AskError extends Error {
	constructor(
		message: string,
		/** The key or sign-in no longer works */
		readonly signedOut = false
	) {
		super(message);
	}
}

/** Each event's data as JSON. Skips comments, which some services send to keep the line open. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let rest = '';
	try {
		for (;;) {
			const { done, value } = await reader.read();
			rest += done ? decoder.decode() + '\n' : decoder.decode(value, { stream: true });
			const lines = rest.split(/\r?\n/);
			rest = lines.pop() ?? '';
			for (const line of lines) {
				const data = /^data: ?(.*)$/.exec(line)?.[1];
				if (data === '[DONE]') return;
				if (data) yield JSON.parse(data);
			}
			if (done) return;
		}
	} finally {
		// Also ends the request when the reader of these events stops early
		void reader.cancel().catch(() => {});
	}
}

const REASONS: Record<number, string> = {
	402: 'Your account has no credit left for this model. Add credit there, or choose a free model.',
	429: 'The service is limiting how often you can ask. Wait a minute, or choose another model.',
	503: 'No provider can run this model right now. Choose another one.'
};

/** Turn a service's refusal into a sentence, keeping what it said. */
export function errorFrom(status: number, said: string): AskError {
	if (status === 401 || /api key not valid|invalid x-api-key/i.test(said)) {
		return new AskError('Your sign-in or key was not accepted. Connect again.', true);
	}
	const reason = REASONS[status] ?? (status >= 500 ? 'The service is having trouble.' : '');
	return new AskError([reason, said && `It said: ${said}`].filter(Boolean).join(' '));
}

/** Fetch JSON or a stream, and throw a readable error for anything but success. */
export async function call(url: string, init: RequestInit): Promise<Response> {
	const response = await fetch(url, init);
	if (response.ok) return response;
	const body = (await response.json().catch(() => null)) as {
		error?: { message?: string };
	} | null;
	throw errorFrom(response.status, body?.error?.message ?? '');
}
