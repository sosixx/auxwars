# Put AUX WARS on auxwars.io

You need access to GitHub, Railway and the company that manages DNS for auxwars.io. DNS is the address book that sends visitors to your server. Review Railway's billing terms before creating resources. A private GitHub repository keeps the code private. Connecting a public domain opens the game to visitors.

## 1. Create the service

1. Sign in to [Railway](https://railway.com/) with GitHub. Choose **New Project** → **Deploy from GitHub repo**.
2. Choose **sosixx/auxwars**. If it is missing, configure the Railway GitHub App and grant access to this repository. Keep GitHub private.
3. Use branch **main** and the repository root. Leave the build and start settings alone. [railway.json](railway.json) selects Railpack, builds and validates the app, starts Node 24 and checks /healthz. Keep one running replica in one region with sleeping disabled.
4. If the first deployment starts immediately, it may stop with “Attach a Railway volume”. Complete the next steps and redeploy.

## 2. Keep the database across restarts

Right-click the empty project canvas, choose **New Volume** or **Create Volume**, select the AUX WARS service and enter **/data** as the mount path. Apply the changes. [Railway volume instructions](https://docs.railway.com/volumes)

The app automatically creates /data/game.sqlite and runs migrations on startup. It refuses to start on Railway without the volume. This is a new database. Existing local or private-host accounts, rooms and scores are separate. Never commit a database to transfer it. Keep the same volume when redeploying, enable volume backups and test restoring a backup before relying on it. Schedule updates between games because a restart can interrupt play.

## 3. Set service variables

Click the service, open **Variables**, then **New Variable**. Enter each name and value separately, without surrounding quotes.

| Name | Value |
| --- | --- |
| NODE_ENV | production |
| APP_ORIGIN | https://auxwars.io |
| BETTER_AUTH_SECRET | For accounts, generate 64 random letters and numbers in a password manager. Save it privately and reuse the same value on redeploys. |

Leave PORT, HOST, DATABASE and RAILWAY_VOLUME_MOUNT_PATH unset. Railway assigns the port and volume path. The app listens on all interfaces. Never paste secrets into chat, GitHub or .env.example.

Guests can play without account credentials. For public accounts, configure email before enabling signups. Without email, password accounts can be created without verifying mailbox ownership. Use the [provider instructions](README.md#provider-setup) and enter credentials only in Railway.

- **Email** — verify a sending domain with Resend and set RESEND_API_KEY and MAIL_FROM. Test verification and password reset.
- **Google** — create a web OAuth client. Set its web origin to https://auxwars.io and redirect URI to `https://auxwars.io/api/auth/callback/google`. Save GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
- **Discord** — add `https://auxwars.io/api/auth/callback/discord` under OAuth2 redirects. Save DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET.
- **Music** — add YOUTUBE_API_KEY for built-in search. See setup below. Direct YouTube links work without a search key. Leave Spotify disabled unless the game has the required approval.
- **Public launch** — supply OPERATOR_NAME, OPERATOR_ADDRESS, CONTACT_EMAIL and MODERATOR_EMAILS, arrange report handling and review [UK-REVIEW.md](UK-REVIEW.md) before opening the domain.

Click **Deploy** to apply pending changes. If needed, choose **Redeploy** under Deployments. Wait for a healthy deployment. The health check runs internally before DNS is connected.

## 4. Connect your domain

1. Open the service's **Settings → Networking → Public Networking → Custom Domain** and enter **auxwars.io**. Select the app's detected listening port if prompted. You don't need a TCP proxy or a separate socket service.
2. Railway displays a **CNAME** routing record and a **TXT** verification record. Copy the exact names and values into your domain provider's DNS editor. The root name is often shown as @. Some editors add .auxwars.io automatically. Avoid adding it twice.
3. Save a copy of the old DNS settings. Replace only conflicting web records for the root. Keep email and unrelated verification records. If the editor rejects a root CNAME, ask the provider for CNAME flattening or a dynamic ALIAS. Avoid fixed IP addresses. Follow [Railway's domain instructions](https://docs.railway.com/networking/domains/working-with-domains).
4. Wait for verification and the HTTPS certificate. To support www as well, add **www.auxwars.io** separately and follow its DNS instructions. It redirects to the main address and keeps invitation links intact.

Railway handles [HTTPS and WebSockets](https://docs.railway.com/networking/public-networking/specs-and-limits). Use https://auxwars.io for the game. Other hostnames, including generated Railway URLs, are intentionally excluded from game access. The health check is available independently.

## 5. Check from outside your home network

1. Open https://auxwars.io/healthz and expect **ok**. Then open https://auxwars.io on your computer.
2. Create a private room and copy its invite link. On a phone, turn off Wi-Fi and open that link over mobile data. Join under a different name. Check chat both ways, ready up and play a round. Refresh the phone to test reconnecting.
3. Leave as host and check that the other player becomes host. Try a public room from another browser. Test real sign-in providers and playback if configured.
4. If health fails, check Railway's deployment logs and the volume first. For a certificate error, check both DNS records. For a rejected origin, use the exact HTTPS address in step 3. If sockets are blocked the game can still refresh over HTTP.

For a local check with Node 24, run `npm ci`, `npm run build`, `npm run validate` and `npm test`. The production test emulates the proxy and uses temporary storage. It cannot verify public DNS, a live certificate or provider accounts.

## Voice and game modes

VIBE, Classic and Underground use the existing rooms and outcomes schema. No manual migration is needed. Open [Voice deployment and safety](VOICE.md) before enabling voice. Leaving it disabled will not prevent deployment or gameplay.

## Selection and registration update

No migration is needed. Selection state uses existing room storage. Keep VOICE_SCOPE=off, VOICE_REVIEWED=false and VOICE_ACCESS_SUBJECTS empty. Review UK-REVIEW.md before rollout. Existing media preferences need a fresh choice because the notice changed.

## Music search setup

1. In [Google Cloud](https://console.cloud.google.com/apis/library/youtube.googleapis.com), select the game project and enable YouTube Data API v3.
2. In [Credentials](https://console.cloud.google.com/apis/credentials), create an API key. Restrict the API to YouTube Data API v3. Browser referrer restrictions will reject server requests. Only restrict by IP if the Railway service has a known static outbound IP.
3. In Railway open production, auxwars, Variables, New Variable. Enter YOUTUBE_API_KEY and paste the key as the value. Deploy the changes. Never put the key in a build variable exposed to browsers, screenshots, support messages or Git.
4. Start a private practice room on auxwars.io. During Pick, search for a known artist and song. Check the title, channel and duration. Accept optional media to test artwork and preview. Lock a track and listen. Missing credentials, permission errors and quota limits have separate messages. Check the Google Cloud quota page before increasing limits. A direct link remains available without a search key.

Search runs through same-origin POST /api. The server uses [search.list](https://developers.google.com/youtube/v3/docs/search/list) and [videos.list](https://developers.google.com/youtube/v3/docs/videos/list). Successful YouTube results are cached in memory for five minutes, up to 150 queries per process. Matching simultaneous requests share one lookup. Each player can search up to 15 times per minute. No extra callback or CORS origin is required. Spotify remains separate and requires game approval, SPOTIFY_GAME_APPROVED=true, SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET.

For isolated browser checks, run node browser-test.mjs and visit http://localhost:3872/test. The separate YouTube button contacts real embeds with two preset URLs and local metadata. It does not test Data API credentials. Autoplay depends on the browser. The shared five-second preparation period is bounded so a blocked or unavailable video cannot hold the room indefinitely. Late players seek to the room clock. Ads and regional restrictions can affect actual audio.
