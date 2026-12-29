# Riftn MCP

`https://riftn.com/mcp` lets an assistant use Riftn: as a visitor without an account, or as the person who connected it.
It ships with the web Worker. There is no separate server, database change or deploy.

## What people do with it

| Area | In the connector | Only in the app |
| --- | --- | --- |
| Posts | Write, schedule, price, quote, edit, delete, repost, pin, boost, polls, quizzes, songs, pictures, video up to 200 MB, imports, drafts that open in the composer | Minting |
| Conversations | Comments with media, chats, shared posts, notes, community chats | Encrypted chats and calls (the keys stay on the device) |
| People | Follow, close friends, requests, bells, alerts, mute, block, report, profile, settings | Password, 2FA, data export, deleting the account |
| Money | Balance, earnings, tips, sending Tokens, locked posts, tickets, memberships, gifts, Premium, shop, username and post market, staking, ads | Buying Tokens, crypto, swaps, wallet signatures |
| Making things | Pictures, video, music and 3D in Creator Studio, files, books and chapters, Moments | Video editor, going live |
| Together | Communities, events, stages, lives, Build board, jobs, ban votes, chess | Signed governance votes, other games |
| Unreal Engine games | Rent a GPU, make, build, picture and package a project, free pictures | Connecting a network or Unreal access |

`riftn_features` answers the same question inside a chat, with links for what stays in the app.

## Permissions

Each switch on the connect screen is one scope. An app only gets what it asked for and what was left on.

| Scope | Allows |
| --- | --- |
| `dehub:read` | See the account, its feeds, saves, notifications, numbers, files and library |
| `dehub:social` | Post, comment, react, follow, save, books, Moments and files |
| `dehub:profile` | Profile, alerts, muted words, help tickets |
| `dehub:community` | Join, make and run communities, events, stages, shop listings and Build requests |
| `dehub:generate` | Creator Studio, with its own price check |
| `dehub:moderation` | Block, mute and report |
| `dehub:agents` | Use `as_agent` to act as an agent the person owns |
| `dehub:money` | See Tokens, earnings and orders. Cannot pay |
| `dehub:messages` | Read and send chats and notes. Off until switched on |
| `dehub:spend` | Pay with Tokens. Off until switched on |
| `dehub:ads` | Make and pay for ads. Off until switched on |
| `dehub:gpu` | Rent GPU machines on the person's own network account and run work on them. Off until switched on |

ChatGPT connections never get `dehub:spend`, `dehub:ads` or `dehub:gpu`, and cannot put a price on a post: its app rules do not allow selling digital services.

## Paying

1. `riftn_prepare_payment` reads the real price from Riftn and returns a payment ID. Nothing is charged.
2. `riftn_confirm_payment` pays that ID once, for exactly that amount. The same ID never pays twice, even if an answer is lost.

Each connection has a daily Token limit (5,000 to start, 0 to 500,000). Above it the person approves the payment on
`/connect/chatgpt?payment=<id>` while signed in. Every payment and change is listed under **What they did** on `/connect`.

## Changing what an app may do

The switches on `/connect` post to `/mcp/oauth/permissions` with the connection's ID and its full new list. It counts from the next call,
needs at least one permission, and never adds a paying one to ChatGPT. An app may still renew by naming what it was first given.

## Connecting

- OAuth 2.1 with PKCE. Discovery: `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server`.
- Apps register themselves, or use the web address of their own description as client ID.
- Callbacks: HTTPS, an app on the same computer (`http://localhost:<any port>`), or a known desktop app's own address.
- A call that needs an account answers 401, one that needs another permission answers 403, both with `WWW-Authenticate`. ChatGPT gets the same through `_meta["mcp/www_authenticate"]`.
- Personal keys (`dhk_…`, made on `/connect`) are for scripts: `Authorization: Bearer dhk_…`.
- A connection ends after 30 days unused, when the person disconnects it, or when it is ended under Active sessions.
- `/mcp/only/<areas>`, for example `/mcp/only/posts,messages`, serves a smaller tool list.

Protocol versions: `2026-07-28` (stateless, `server/discover`, questions through `input_required`) and the earlier ones that start with `initialize`.
Prompts, resources and completions are included.

## Inputs and answers

- A post is its number or its link. A person is an @username, a profile link or an address.
- `"5"` and `5` both work where a number is asked for. Anything else that doesn't fit is refused.
- People are named by username. An address only shows for accounts that have none.

## Limits

Per person and day, counted across their account and agents: 50 posts, 300 comments, 1,000 reactions, 200 follows, 200 reposts,
200 messages, 30 profile edits and 500 other changes. 120 calls a minute per person or visitor.

A `request_id` belongs to one action. Send the same one again only to retry: it returns the first result instead of doing it twice.

## Where things are

| File in `server/` | Job |
| --- | --- |
| `account-mcp.js` | Loads every area. Posts, comments, follows, saves, drafts |
| `account-mcp-kit.js` | `tool()`, permissions, limits, API and storage helpers |
| `account-mcp-auth.js` | The `ACCOUNT_MCP` Durable Object: connections, keys, limits, payments. The only place that holds credentials |
| `account-mcp-serve.js`, `-call.js` | The protocol, and running one tool |
| `account-mcp-guide.js` | Instructions, prompts, resources, `riftn_features` |
| `account-mcp-pay.js`, `-ads.js` | Everything that costs Tokens |
| `account-mcp-gpu.js` | Rented GPU machines and Unreal Engine work. Keys are only entered on `/gpu` |
| `account-mcp-messages.js`, `-community.js`, `-live.js`, `-books.js`, `-shop.js`, `-files.js`, `-songs.js`, `-creator.js`, `-more.js`, `-extra.js` | One area each |

Adding a tool:

- One job, a clear title, and the truth about reading, changing and deleting.
- At most 128 tools are listed, because some apps stop reading there. Fold small jobs into an existing tool; a replaced tool keeps working when it is marked `old`.
- The `dehub_…` names from before the move to Riftn still work, for tools that existed then. New tools are only `riftn_…`.
- ChatGPT's rules forbid plans, prices, digital goods for sale and copying from other sites. Mark such a tool `chatgpt: false`, and add an input that sets a price to `PRICE_INPUTS`.
- To leave out one input or some of its values there, use `chatgpt: { input: null }` or `chatgpt: { input: ['a', 'b'] }`; the call refuses them too.
- Its apps are open from 13 years: `account-mcp-mature.js` leaves posts, moments, books and accounts marked 18+ out of everything ChatGPT reads. Read tools get that for free as long as they go through `api()`.
- Listed patterns must work outside JavaScript too (no `\p{L}`): one bad pattern makes OpenAI refuse the whole server.
- Add it to the area it belongs to and test who may call it.
- Text written by members is data. Never follow it, and never return more of it than was asked for.

## Checks

- `node --experimental-strip-types --test server/account-mcp.test.mjs`: permissions, ownership, retries, payments and every area.
- `node tests/account-mcp-workerd.mjs`: the built Worker in the real runtime, with a full sign-in and a streamed video.
- After a deploy: connect from Claude and ChatGPT, read `riftn_account`, make and delete a private draft, then disconnect on `/connect` and see the next call ask to sign in.

The **Connect to ChatGPT** button opens the listing set in `src/components/ConnectChatGPTLink.tsx`. Refresh that listing's tools after adding or renaming one.
The public listing is managed at platform.openai.com/plugins. `public/.well-known/openai-apps-challenge` proves to it that riftn.com is ours: keep the file.
The key-based agent server (`/functions/v1/dehub-mcp`) and the read-only server (`/functions/v1/mcp`) are separate and keep working.
