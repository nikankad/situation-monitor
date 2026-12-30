import type { D1Database, RateLimit } from '@cloudflare/workers-types';

declare global {
	namespace App {
		interface Platform {
			env: {
				DB: D1Database;
				LIMIT?: RateLimit;
				/** Without both, signing in with Google isn't offered */
				GOOGLE_CLIENT_ID?: string;
				GOOGLE_CLIENT_SECRET?: string;
			};
		}
	}
}

export {};
