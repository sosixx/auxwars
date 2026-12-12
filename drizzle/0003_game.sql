CREATE UNIQUE INDEX account_provider_identity ON account(providerId,accountId);
--> statement-breakpoint
CREATE UNIQUE INDEX user_handle ON user(name COLLATE NOCASE);
--> statement-breakpoint
CREATE TABLE portraits(id TEXT PRIMARY KEY, uid TEXT UNIQUE NOT NULL REFERENCES user(id) ON DELETE CASCADE, png TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE providers(uid TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, provider TEXT NOT NULL, url TEXT NOT NULL, PRIMARY KEY(uid,provider));
--> statement-breakpoint
CREATE TABLE outcomes(uid TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, game TEXT NOT NULL, mode TEXT NOT NULL, won INTEGER NOT NULL, votes INTEGER NOT NULL, genres TEXT NOT NULL, finished INTEGER NOT NULL, PRIMARY KEY(uid,game));
--> statement-breakpoint
CREATE TABLE blocks(owner TEXT NOT NULL, subject TEXT NOT NULL, label TEXT NOT NULL, made INTEGER NOT NULL, PRIMARY KEY(owner,subject));
--> statement-breakpoint
CREATE TABLE cases(id TEXT PRIMARY KEY, reporter TEXT NOT NULL, subject TEXT, kind TEXT NOT NULL, detail TEXT NOT NULL, room TEXT, made INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', decision TEXT, changed INTEGER);
--> statement-breakpoint
CREATE TABLE sanctions(subject TEXT PRIMARY KEY, untilTime INTEGER NOT NULL, reason TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE limits(bucket TEXT PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX rooms_updated ON rooms(updated);
