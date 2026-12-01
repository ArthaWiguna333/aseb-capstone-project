# Service finder capstone

The capstone for the Algolia Search Engineering Basic (ASEB) certification: one sandbox app that covers data foundation, relevance, UX and events. It uses the content model of a client's cancer support service finder, filled with dummy data, and runs against a sandbox Algolia app only.

Built with Vite and vanilla JavaScript, InstantSearch.js 4, `algoliasearch` v5 and `search-insights` 2. [PLAN.md](PLAN.md) has the step-by-step plan, the reasoning behind each design choice and the test notes.

## The app

| Page | What it does |
|---|---|
| `/` (home) | Autocomplete on service names. Picking a suggestion opens that service. Pressing Enter opens the search page with the query |
| `/search.html` | The full search: search box, results with highlighted names and description snippets, filters, 'Sort by', pagination, and a custom location and cancer filter |
| `/service.html?objectID=…` | One service's details, with Call, Email and Visit website. Using any of them is the conversion |

## Setup

1. `nvm use`. Vite 8 needs the Node version in `.nvmrc`.
2. `npm install`
3. Copy `.env.example` to `.env.local` and add your **sandbox** app's App ID, search-only key and admin key (Algolia dashboard > Settings > API Keys). Never use the client's app. Git ignores `.env.local`.
4. `npm run settings`, then `npm run push`
5. `npm run dev`, and open the address Vite prints

## Commands

| Command | What it does |
|---|---|
| `npm run settings` | Applies [config/index-settings.js](config/index-settings.js): creates both replicas, sets the main index and gives each replica its sort. Reads the live settings back to confirm |
| `npm run push` | Pushes [data/services.json](data/services.json) with the API client. Safe to run again |
| `npm run sync:update` | Sync demo: a partial update to one service (see 'Keeping the index fresh') |
| `npm run sync:delete` | Sync demo: deletes one service. `npm run push` brings it back |
| `npm run dev` | Runs the app locally |
| `npm run build` | Builds the three pages into `dist/` |

Scripts in `scripts/` run in Node with the admin key. Code in `src/` runs in the browser with the search-only key only.

## Data

[data/services.json](data/services.json) holds 183 dummy records: 164 services and 19 organisation records, from 56 made-up organisations.

### What's real and what's invented

| Real (the client's content model) | Invented |
|---|---|
| All 38 field names, their types and their order | Every organisation and service name |
| Filter labels (services, cancer types, stages, delivery methods, costs and so on), cleaned of the duplicates and test values in the real index | Descriptions, opening hours and IDs |
| Towns, postcodes, states and regions, so postcode search works | Street addresses ('Example Street', 'Demo Lane' and so on) |
| | Phone numbers, from the ranges the ACMA sets aside for fiction |
| | Emails and websites, on the reserved `example.org` domain |

Any resemblance to a real organisation is a coincidence.

### Rules the data follows

- Every record has the same 38 fields as the client's records, in the same order.
- Cancer type is either 'All cancers' or specific types, never both. The same goes for 'All stages' and specific stages.
- National records list all eight states and all three regions.
- Local records list one state and one region, plus an address in that state.
- `hasCatchmentPostcode` is `true` only when `catchmentPostcodes` has values.
- Records from an Aboriginal community controlled health organisation (`isAccho: true`) target Aboriginal and Torres Strait Islander people.
- `objectID`, `serviceId` and `url` are unique.

Common services (transport, support groups, accommodation) are run by many organisations, as in a real directory, so plenty of records share a name. Those ties are what custom ranking breaks.

## Relevance decisions

Every index setting lives in [config/index-settings.js](config/index-settings.js), applied through the API by `npm run settings`, so the settings are version-controlled and the same on every run.

The main index (`dev_services`) is ranked by relevance. Two replicas give the user 'Sort by' options. Postcode and cancer type priority are added at search time.

### Searchable attribute order

A match in a higher attribute ranks above a match in a lower one. Every attribute is `unordered`, because in a service name the first word isn't more important than the third: 'Free wig library' and 'Wig library' are equally about wigs.

| Order | Attribute | Why it sits here |
|---|---|---|
| 1 | `serviceName` | What the service is called. The most specific signal |
| 2 | `services` | What kind of help it gives ('Getting to treatment', 'Emotional support'). Short, fixed labels, so they add matches without noise |
| 3 | `cancerType` | Which cancers it's for, so searches like 'breast' or 'bowel' work |
| 4 | `organisationName` | Who runs it. Organisation names are full of generic words ('Cancer Support', 'Foundation'). Higher up, a search for 'support' would push every service from 'Bluegum Cancer Support' above better matches. Searching an organisation's name still works, because nothing else matches |
| 5 | `description` | Long text, the weakest signal. It catches words that appear nowhere else, such as 'chemotherapy' or 'yoga' |

**Why five, when the client's index searches only three** (`serviceName`, `organisationName`, `cancerType`)? With those three, searching our data for 'getting to treatment', 'emotional support', 'somewhere to stay' or 'nutrition' finds nothing, even though the first three are the site's own filter labels. With all five, those searches return 29, 80, 13 and 5 services.

**Not searchable on purpose:**

- `cancerStage`, `deliveryMethod`, `serviceCost` and `eligibility` are filters, not search terms. Searching 'free' or 'phone' would match nearly everything.
- Address fields, because the postcode filter handles location.
- Contact details, IDs and URLs, so a number in the search doesn't match phone numbers.

### What custom ranking does

Custom ranking is business relevance. It **only applies after every text rule ends in a tie**. Algolia ranks by typo, geo, words, filters, proximity, attribute and exact first, and custom ranking comes last. So it matters most when the search box is empty, and for broad searches like 'support' where many services match equally well.

**How to read a rule:** `asc` is smallest first and `desc` is largest first. For true or false fields, false counts as smaller than true, so `asc` puts false first and `desc` puts true first.

| Order | Rule | Read it as | Result | Why |
|---|---|---|---|---|
| 1 | `asc(isOrganisation)` | `isOrganisation`, false first | **Services first**, organisation records last | People come to find help they can use, not an organisation's profile |
| 2 | `desc(isNational)` | `isNational`, true first | **National services first**, local services after | Without a postcode we don't know where someone is, and national services are open to everyone |
| 3 | `asc(serviceName)` | `serviceName`, A to Z | **Alphabetical** | A stable, predictable order |

**The rules work like sorting a spreadsheet by one column, then the next.** Rule 2 only sorts records that are equal on rule 1, and rule 3 only sorts records that are equal on rules 1 and 2. An empty search ranks these four records:

1. **Cancer information and support line** (Bluegum): a service (rule 1), and national (rule 2)
2. **Cancer support group** (Gumleaf, Ballarat): a service, local, and 'C' comes before 'V' (rule 3)
3. **Volunteer transport to treatment** (Kindred Wheels, Ballarat): a service, local, 'V'
4. **Bluegum Cancer Support**: an organisation record, so last (rule 1), even though it's national

**Why the rules are in this order:** the two true or false rules only have two values each, so they leave plenty of ties for the next rule. Names are almost all different, so A to Z goes last, because anything after it would rarely apply.

### Sort replicas

| Replica | Ranking | Use case |
|---|---|---|
| `dev_services_name_asc` | `asc(serviceName)`, then the default rules | 'Sort by: A to Z'. Scanning a list, or finding a service you already know the name of |
| `dev_services_updated_desc` | `desc(lastModifiedDateTime)`, then the default rules | 'Sort by: Recently updated'. For staff and health professionals checking what's changed. It says 'updated', not 'new', because the date is when the listing was edited |

- **The user picks the order.** The 'Sort by' dropdown switches index, and relevance (the main index) is the default.
- **Settings are shared.** The replicas get the main index's searchable attributes, facets and custom ranking (`forwardToReplicas`), and each sets its own `ranking`.
- **Sorting is strict.** The sort comes before every other rule, so 'A to Z' is purely A to Z and the postcode and cancer type boosts below no longer change the order. The filters still apply.
- **No extra date field was needed.** `lastModifiedDateTime` is a text date, but every record uses the same format, so text order matches date order. Tested: a service updated by `npm run sync:update` jumps to the top.

### Postcode and cancer type priority

The custom location and cancer filter adds these to each search. They aren't index settings, because they depend on what the user picked. For postcode 3350 (Ballarat, VIC) and Breast cancer, the search page sends:

```js
filters:
  '(isNational:true OR state:VIC OR catchmentPostcodes:"3350")' +
  ' AND (isNational:true OR hasCatchmentPostcode:false OR catchmentPostcodes:"3350")',
facetFilters: [['cancerType:Breast cancer', 'cancerType:All cancers']],
optionalFilters: [
  'catchmentPostcodes:3350<score=2>',
  'isNational:false<score=1>',
  ['cancerType:Breast cancer<score=4>'],
],
```

**Filters decide which services show:** national services, plus services in the postcode's state, plus services whose catchment covers the postcode. A local service with a catchment only shows inside it. For cancer type, it's the selected types plus 'All cancers', so general services stay alongside specialist ones. Cancer stage works the same way with 'All stages'.

**Optional filters decide the order.** Each matching optional filter adds its score, and Algolia ranks the totals in its `filters` rule:

| | Catchment covers the postcode | Local, same state | National |
|---|---|---|---|
| Made for the selected cancer type | 7 | 5 | 4 |
| 'All cancers' | 3 | 1 | 0 |

- **The postcode boost uses `isNational:false`, not the state.** National records list every state, so a state boost would lift them too.
- **Cancer type weighs 4,** more than the best postcode total (3), so a service made for the selected cancer always ranks above a general one.
- **Several selected cancer types go in one group,** so a service matching two of them doesn't score twice.

Three consequences worth knowing:

1. **National first, unless there's a postcode.** With no postcode, custom ranking puts national services first. With one, the boosts put local services first. That's deliberate: once we know where someone is, nearby services matter more.
2. **Boosts beat attribute order.** `filters` comes before `attribute` in the ranking. So with a postcode entered, a local service matching on its organisation name ranks above a national service matching on its service name. Typos and missing words still count first.
3. **Custom ranking still breaks ties inside each group:** services before organisation records, then A to Z.

### What testing showed

We checked the live index with Algolia's ranking info (`getRankingInfo`), and every expectation held:

- **Empty search:** custom ranking alone orders all 183 records. Positions 1 to 46 are national services, 47 to 164 local services, and 165 to 183 organisation records.
- **`support group`:** the top 28 results tie on every text rule, and custom ranking puts the nine national telephone groups first.
- **`bluegum`:** the organisation record ranks first because it matches on `serviceName` (attribute 1). Its five services match on `organisationName` (attribute 4).
- **`getting to treatment` and `chemotherapy`:** they find 29 services through the `services` tag and 8 through `description` only. The client's three searchable attributes find none of them.
- **Postcode 3350 and Breast cancer:** each of the 43 results scores exactly what its own data says. The five national breast cancer services score 4, the Ballarat catchment service 3, the 22 other local VIC services 1, and the 15 national 'All cancers' services 0. (None of the breast cancer services are local to Ballarat, so the 7 and 5 rows of the score table don't come up.)
- **Both replicas:** strict A to Z, and strictly most recently updated first.

## Keeping the index fresh

| Change in the CMS | Script | Algolia method | Why this method |
|---|---|---|---|
| A full export of the data | `npm run push` | `saveObjects` | Adds new records and replaces any with the same `objectID`, so it never makes duplicates |
| A service edits some fields (hours, phone) | `npm run sync:update` | `partialUpdateObject` | Changes only the attributes sent. Everything else stays. `createIfNotExists: false` stops it creating a half-empty record if the service was deleted |
| A service closes | `npm run sync:delete` | `deleteObject` | Removes the record. Pushing the full file again doesn't remove records, so a deletion needs its own call |

- **Replicas follow automatically**, a few seconds behind the main index. `waitForTask` only waits for the main index, so the update script waits until the replica has caught up before reading it.
- **Each script prints a before and after.** The update also shows the edited service jumping to the top of 'Recently updated'.

## Search UI

The search page uses the built-in InstantSearch widgets (`searchBox`, `stats`, `sortBy`, `refinementList`, `currentRefinements`, `clearRefinements`, `hits`, `pagination` and `configure`), plus one custom widget.

- **Highlights and snippets:** service and organisation names use `Highlight`, which shows the whole value with matches marked. Descriptions use `Snippet`, which shows about 20 words around the match.
- **Shareable URLs:** routing is on, so the query, filters, sort and page are in the URL. Links can be shared and the back button works.
- **Search-only key in the browser:** browser code uses the lite client with the search-only key. The admin key has no `VITE_` prefix, so Vite can't put it in the build. Checked: it appears in none of the built files.

### The custom widget

The location and cancer filter (postcode box, cancer type list, cancer stage list) is built on **our own connector**, [src/widgets/connect-location-and-cancer.js](src/widgets/connect-location-and-cancer.js). The markup is in [location-and-cancer.js](src/widgets/location-and-cancer.js).

- **What it does:** ticking a cancer type adds 'All cancers' to the filter and the boost to the ranking. A postcode adds the location filter and its boosts.
- **Why our own connector, not the built-in ones:** InstantSearch doesn't batch searches, and each built-in connector's `refine()` sends its own. Ticking 'Breast cancer' changes three things (the type, the automatic 'All cancers' and the boost), so built-in connectors would send three searches, with the results flickering in between. Our connector changes all three in one state update, so every change is one search.
- **Survives reloads:** it keeps its selections in the URL, so reloading, the back button and shared links keep the postcode and ticks. The default routing would have dropped a postcode set with `configure`.

## Events

Events are on through `search-insights` ([src/lib/insights.js](src/lib/insights.js)), with the cookie on so the anonymous `userToken` stays the same from the search page to the service page.

| Page | When | Event | Type | Sent by |
|---|---|---|---|---|
| Search | Results appear | Hits Viewed | View | InstantSearch, automatically |
| Search | A filter is ticked | Filter Applied | Filter click | InstantSearch, automatically. Our connector sends the same event for cancer type and stage |
| Search | A result is opened | Service Clicked | Click after search, with `queryID` and position | `sendEvent` in the result template |
| Home | Suggestions appear, or one is clicked | Hits Viewed, Hit Clicked | View, click after search | The autocomplete widget, automatically |
| Service | The page loads | Service Viewed | View | `aa` |
| Service | Call, Email or Visit website | Service Contacted | Conversion after search, with the `queryID`. A plain conversion when the page was opened without one | `aa` |

- **Contacting a service is the conversion.** A service finder succeeds when someone gets in touch with help.
- **The `queryID` and index travel in the service page URL** (`?objectID=…&queryID=…&index=…`). The conversion credits the search that found the service, and the index that ran it, which is a replica when the results were sorted.
- **Each action is sent once,** by `sendEvent` or `aa`, never both.

**To see them:** open the search page, click a result, then click 'Visit website'. In the Algolia dashboard's Events debugger (Data sources > Events), 'Service Clicked' and 'Service Contacted' arrive with the same `queryID`. In testing, the Insights API accepted every event with HTTP 200.

## Training checklist

| Training item | Where the capstone covers it |
|---|---|
| Indexing script pushes from JSON plus another method (API client or CLI) | `npm run push` reads `data/services.json` and pushes it with the API client ([scripts/push.js](scripts/push.js)) |
| A partial update or sync script keeps the index fresh | `npm run sync:update` (partial update) and `npm run sync:delete` (delete) |
| Index settings applied through the API and version-controlled | [config/index-settings.js](config/index-settings.js), applied by `npm run settings` |
| Experimented with searchable attribute order and custom ranking, and can explain each | 'Relevance decisions' above, including 'What testing showed' |
| Search box, hits with highlighting or snippets, a refinement list and pagination | The search page ([src/search/main.js](src/search/main.js)) |
| Autocomplete | The home page ([src/home/main.js](src/home/main.js)) |
| A custom widget built with a connector | The location and cancer filter, on our own connector |
| Only the search-only key in the browser | [src/lib/search-client.js](src/lib/search-client.js). The admin key isn't in the build |
| Click and conversion events sent with `queryID` | 'Service Clicked' and 'Service Contacted' (see 'Events') |
| Events visible in the Algolia dashboard | Check in the Events debugger (see 'Events') |
| Capstone: everything working together in one app | Data, settings, search, filters, sort, events and sync all run against the same index |
| Capstone: the README explains the relevance decisions | 'Relevance decisions' above |

## Known limitations

- **ACCHO records show to everyone.** The client hides records from Aboriginal community controlled health organisations by default and only shows them through a 'Who is this for' filter. The capstone leaves both out.
- **Identical service names have no set order** when nothing else separates them, such as the 17 'Volunteer transport to treatment' services without a postcode. A fourth custom ranking rule, `asc(organisationName)`, would fix it.
- **Picking a suggestion with the keyboard sends no click event.** The autocomplete widget only sends one for a mouse click in this version.
- **Postcodes near state borders use their range's main state.** The postcode-to-state lookup uses Australia Post's ranges, and a few border postcodes also cover a town in a neighbouring state.

## Project structure

```
aseb-capstone-project/
├── index.html, search.html, service.html   the three pages
├── vite.config.js                          lists the pages for the build
├── config/index-settings.js                every index and replica setting
├── data/services.json                      the dataset
├── scripts/                                Node, admin key
│   ├── lib/algolia.js                      admin client and check helpers
│   ├── settings.js
│   ├── push.js
│   └── sync/update-service.js, delete-service.js
└── src/                                    browser, search-only key
    ├── lib/                                search client, insights, URLs, filters, postcode lookup
    ├── widgets/                            the custom connector and widget
    ├── home/, search/, service/            one main.js per page
    └── style.css
```
