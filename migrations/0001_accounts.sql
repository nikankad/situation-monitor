-- Accounts. No email addresses, no passwords, and no list of what anyone read.

CREATE TABLE users (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	-- Google's own number for the person, if they sign in that way
	google_id TEXT UNIQUE,
	created_at INTEGER NOT NULL
);

CREATE TABLE passkeys (
	id TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	public_key TEXT NOT NULL,
	counter INTEGER NOT NULL,
	transports TEXT NOT NULL,
	created_at INTEGER NOT NULL
);
CREATE INDEX passkeys_by_user ON passkeys (user_id);

-- Only a hash of the session's token is kept, so a copy of this table signs no one in
CREATE TABLE sessions (
	token_hash TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_by_user ON sessions (user_id);

-- Sign-ins that have begun but not finished. Each can be used once.
CREATE TABLE flows (
	token_hash TEXT PRIMARY KEY,
	kind TEXT NOT NULL,
	data TEXT NOT NULL,
	expires_at INTEGER NOT NULL
);

-- What the reader set up: topics and what to show more or less of (src/lib/monitor/profile.ts)
CREATE TABLE profiles (
	user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
	data TEXT NOT NULL,
	-- Goes up with every save, so that two devices can't overwrite each other unseen
	revision INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);
