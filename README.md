# Aux Wars

Run from this folder with Node 24 or newer. No package installation required.

    node start.mjs

Open http://localhost:3847 in separate browser profiles or devices. One browser profile represents one player. Use HTTPS for remote guests. For a Node host, set HOST to 0.0.0.0 and PORT to its assigned port, put HTTPS in front of the app, and keep game.sqlite on a persistent disk. Use one instance. DATABASE overrides the SQLite file path. The Sites deployment uses D1 instead. A private Sites deployment requires platform access even with a room code. The game has no account requirement of its own.

## Music

Paste a YouTube video or Spotify track URL for validation via official oEmbed and preview in the official player. Spotify links may supply only a title and cover. YouTube credits show the uploading channel. Provider restrictions, account requirements, regional availability and autoplay settings can affect audio. The game synchronizes listening windows and requests YouTube playback at the elapsed offset. Press play on Spotify. Use the external link when embedding is unavailable.

Optional server environment variables enable integrated search. Set YOUTUBE_API_KEY for YouTube Data API v3 and both SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET for Spotify Web API client credentials. Spotify search requests the GB market. Respect provider quotas and access rules. For local use, place values in an untracked .env file and run node --env-file=.env start.mjs. Never put these values in worker/client.js or game.js.

## Rules

The host sets visibility, genre pool, number of rounds, picking time, listening time and voting style. Everyone must ready up. Each new spin excludes used genres until the pool runs out. The server checks provider URLs and rejects duplicate canonical links or matching title and artist within each round. Different uploads and alternate releases may evade matching.

Each standard vote gives one point. Ranked ballots give 3, 2, 1 points to up to three eligible tracks. In a duo each listener gives an encore point or passes. Ties share the win. Scores survive refreshes. Missing a submission window skips your pick. Voting closes after 40 seconds or when all eligible players vote.

Rooms poll about once a second. Reloading restores the seat using the same browser storage. After 22 seconds offline another player can host. Waiting-room seats expire after 90 seconds away. Creating a room clears rooms idle for over a day. Before broad public use, add deployment-level traffic limits, moderation and monitoring for API budgets. Anonymous players can use multiple devices.

## Development

Run node test.mjs for deterministic gameplay checks using SQLite, an accelerated clock and stubbed provider metadata. Run node scripts/build.mjs and node scripts/validate-artifact.mjs to generate and verify the Worker. The D1 schema is in drizzle/0001.sql.


## Admin tools

Choose Admin · Test with bots on the home screen to start a private practice room. Use the suggested DJ Test nickname or type your own. Ready up and start the battle. Choose one bot to test encore scoring, or two for regular voting. Change voting and timing in Settings. In a private lobby, the host can add or remove bots through Admin · Bots. Public rooms exclude bots.

DJ Echo and MC Orbit use a fixed playlist of YouTube links and vote randomly. These test picks do not attempt to match every genre. During a bot game the host can choose a sample for their own submission and skip timed phases. Ending picks or closing voting early forfeits any outstanding human submissions or votes.
