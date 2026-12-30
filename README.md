# Pikadex

A trading-card collection tracker that grew into an app: what you own in each set, what it is worth over time, what is left to find, and a card battle mode that plays by the printed text of the cards.

It is a personal project for a small group of people. This repository is its code with a **demo mode**: the whole app, server included, runs in your browser on a made-up collection.

![Home: collection value, want list, apps and a map of every era of the card game](docs/screenshots/home.webp)

## Try it

**Online: [pikadex.tc-ventures.ca](https://pikadex.tc-ventures.ca)**. Press Start the demo; there is no account to make.

To run it on your own computer, you need [Node.js](https://nodejs.org) 22 or newer and a current browser.

```sh
git clone https://github.com/DriftingSplash9/pikadex.git
cd pikadex
npm install
npm run demo        # then open http://localhost:8803
```

Nothing is sent anywhere, and the demo never calls another site. The collection, the three people and the price history are made up, and card pictures are drawn stand-ins. The **Demo** tab at the left edge switches between the three people (to try trading and comparing) and starts afresh.

## What it does

**Sets.** Progress toward the main set, the set with its secret cards, and every finish. What it would cost to finish, the cheapest cards missing, and a printable checklist.

![A set's dashboard](docs/screenshots/set-dashboard.webp)

**Prices.** A daily job stores one price per card, so the value of the collection has a history, and each change is traced to the cards behind it.

![Price history](docs/screenshots/price-history.webp)

**Battle.** Matches against the computer at four levels, or against another person. A coach suggests the next move and says why. There are also tournaments for up to eight people.

![A match, with the coach explaining the next move](docs/screenshots/battle.webp)

**Packs.** A pack-opening game with play money. Its cards go into a separate virtual collection, which can be used in Battle.

![Opening a pack](docs/screenshots/pack-opening.webp)

**Trading.** People choose what others may see, compare binders, and swap virtual cards.

![The trade counter](docs/screenshots/trade-counter.webp)

**Phones first, light and dark.**

<img src="docs/screenshots/phone-home.webp" width="300" alt="Home on a phone, in dark mode"> <img src="docs/screenshots/phone-set.webp" width="300" alt="A set on a phone, in dark mode">

## How it is built

- **Front end:** plain JavaScript, HTML and CSS, no framework. `tools/pages/build.mjs` joins the files in `pages/` into one script per page.
- **Back end:** one Cloudflare Worker (`src/worker.js`) with a D1 (SQLite) database. Card pictures and data come through the Worker, so a page only ever talks to its own address.
- **Accounts:** a name and a passphrase (PBKDF2), sessions in signed cookies, invite codes stored as hashes, and limits on wrong tries by address, name and device. Every page has a Content-Security-Policy with a fresh nonce.
- **Your data is yours:** each person can download everything saved for them, bring it back, or delete it.

| Folder | What is in it |
|---|---|
| `src/` | The Worker: accounts, collections, prices, trades, online matches, tournaments |
| `pages/` | Sources of the pages |
| `public/` | What is served, including the Battle engine (`battle.js`) and card texts (`bd/`) |
| `demo/` | The in-browser demo |
| `tools/` | Builders, and the tests in `tools/test/` |

## Problems worth describing

**A rules engine that reads the cards.** Cards describe their effects in English, in wording that changed over 25 years. Battle turns that text into game actions with a table of patterns instead of code per card. `tools/battle-progress.mjs` measures it: of the 13,366 cards it knows, it can play 13,365, and the other one has no card data to read. The test gate fails if any card starts to play worse.

**One engine on both sides.** An online match runs the same `battle.js` in the Worker, so the server decides what happened, and neither player is sent the other's hand or deck.

**Saving without losing cards.** Two open tabs could each save an old copy of the game and wipe out the other's cards. Now a save says which version it started from and only what changed, and it all lands in one database transaction or is refused. Trades work the same way.

**Running the real server in the browser.** The first demo was a second, simplified API, and it fell behind the app. This one bundles the real Worker into a service worker. `demo/shims.js` stands in for the parts Cloudflare provides, with SQLite compiled to WebAssembly in place of D1. New features work in the demo without being written twice.

**Pictures that do not hold a page up.** Card pictures come from several public sources that are sometimes slow or missing one. The Worker asks them all at once, takes the first real image, gives the smallest version a short grace period to catch up, and remembers a miss only when every source clearly said no.

## Tests

```sh
npm test
```

runs `tools/test/gate.mjs`: page checks, the Battle rules, and simulated matches, then the same requests a browser would make against a throwaway local Worker and database. It takes several minutes. The first run downloads two sets of card texts from TCGdex.

## Running your own copy

1. `npm install`, then copy `wrangler.example.jsonc` to `wrangler.jsonc` and follow the notes at the top of it.
2. Make the database tables with `schema.sql`, and set the secrets.
3. `npx wrangler deploy`

Some things are left out on purpose: card scans and product photos, drawings made from official pictures, the picture list used to recognise a card without AI, and the real shops the store-price reader checks (`src/stores.js` has two example entries).

## Author

Built by Thomas Cheesman: [tc-ventures.ca](https://tc-ventures.ca) · [thomascheesman.ca](https://thomascheesman.ca)

## Licence and credits

The code is under the [MIT License](LICENSE). These belong to their makers:

- **Card names, texts and data:** [TCGdex](https://tcgdex.dev), the [Pokémon TCG API](https://pokemontcg.io) and [TCGCSV](https://tcgcsv.com). Era notes were written from [Bulbapedia](https://bulbapedia.bulbagarden.net). Some tournament deck lists are from [Limitless TCG](https://limitlesstcg.com).
- **Prices:** TCGplayer (through TCGCSV) and PriceCharting; exchange rate from the Bank of Canada.
- **Lake photo:** Les Elby, [Unsplash](https://unsplash.com) License. The Battle mats and effect pictures were made with an AI image tool.
- **Music and sounds:** all CC0, listed in [docs/music.md](docs/music.md).
- **Fonts:** Fredoka, Nunito and JetBrains Mono (SIL Open Font License 1.1), Luckiest Guy (Apache License 2.0).
- **Demo database:** [sql.js](https://github.com/sql-js/sql.js) (MIT).

## Not affiliated

A non-commercial fan project. Pokémon and all related names are trademarks of Nintendo, Creatures Inc., GAME FREAK inc. and The Pokémon Company. This project is not affiliated with, sponsored or endorsed by them. No card scans, official artwork or logos are included in this repository.
