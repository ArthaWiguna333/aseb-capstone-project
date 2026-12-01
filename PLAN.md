# Capstone plan

Last updated: 1 December 2026

## Introduction

This repo is the capstone for the Algolia Search Engineering Basic (ASEB) certification. The brief is to build one sandbox app, end to end, that covers data foundation, relevance, UX and events, using a realistic content dataset. If a client project using Algolia is in the pipeline, the brief says to use that platform's content model.

**Done when:**

- All repo items from the earlier training steps (data foundation, relevance, UX and events) work together in one app
- The README explains the relevance decisions: searchable attribute order and what custom ranking does

### Approach

- **One app, not a set of demos.** The pieces depend on each other: the data has the fields that ranking and filters use, the settings decide what the page can filter and sort by, and search passes a `queryID` to the detail page so events credit the right search.
- **A real client's content model.** The app uses the record shape of a client's cancer support service finder: the same 38 fields, types and filter labels. Every value is dummy data, so the repo holds nothing confidential.
- **Vite and vanilla JavaScript**, with InstantSearch.js, matching the training material.
- **A sandbox Algolia app only.** Nothing in this repo connects to the client's app.

### The dataset

[data/services.json](data/services.json) holds 183 dummy records (164 services and 19 organisation records, from 56 made-up organisations). The [README](README.md) explains what's real, what's invented and the rules the data follows.

### Status

| Step | Status |
|---|---|
| Repo setup and dataset | Done |
| [Relevance design](#relevance) | Done |
| [Step 1: push data and settings](#step-1-push-data-and-settings) | Done |
| [Step 2: search UX UI](#step-2-search-ui) | Done |
| [Step 3: events](#step-3-events) | Done |
| [Step 4: README](#step-4-readme) | Done |

## Relevance

The main index is ranked by relevance. Replicas only provide 'Sort by' options the user picks. Postcode and cancer type priority are applied at search time, on the main index.

### Index settings

```js
// dev_services (main index, ranked by relevance)
searchableAttributes: [
  'unordered(serviceName)',       // 1. what the service is called
  'unordered(services)',          // 2. what kind of help it gives
  'unordered(cancerType)',        // 3. which cancers it's for
  'unordered(organisationName)',  // 4. who runs it
  'unordered(description)',       // 5. long text, a catch-all
],
attributesForFaceting: [
  'searchable(services)',         // filter people can see, with a search box
  'cancerType',
  'cancerStage',
  'deliveryMethod',
  'serviceCost',
  'filterOnly(state)',            // used in filters and boosts, never shown
  'filterOnly(isNational)',
  'filterOnly(hasCatchmentPostcode)',
  'filterOnly(catchmentPostcodes)',
],
customRanking: ['asc(isOrganisation)', 'desc(isNational)', 'asc(serviceName)'],
replicas: ['dev_services_name_asc', 'dev_services_updated_desc'],
```

### Searchable attribute order

A match in a higher attribute ranks above a match in a lower one. Every attribute is `unordered`, because in a service name the first word isn't more important than the third ('Free wig library' and 'Wig library' are equally about wigs).

| Order | Attribute | Why it sits here |
|---|---|---|
| 1 | `serviceName` | What the service is called. The most specific signal |
| 2 | `services` | What kind of help it gives ('Getting to treatment', 'Emotional support'). Short, fixed labels, so they add matches without noise |
| 3 | `cancerType` | Which cancers it's for, so searches like 'breast' or 'bowel' work |
| 4 | `organisationName` | Who runs it. It sits below the service fields because organisation names are full of generic words ('Cancer Support', 'Foundation') that would otherwise push every service from those organisations above better matches. Searching for an organisation by name still works, because nothing else matches |
| 5 | `description` | Long text, the weakest signal. It catches words that appear nowhere else, such as 'chemotherapy' or 'yoga' |

**Why `services` and `description` are searchable:** with only the client's three attributes (`serviceName`, `organisationName`, `cancerType`), searching our data for 'getting to treatment', 'emotional support', 'somewhere to stay' or 'nutrition' finds nothing, even though the first three are the site's own filter labels. With all five, those searches return 29, 80, 13 and 5 records.

**Not searchable on purpose:**

- `cancerStage`, `deliveryMethod`, `serviceCost` and `eligibility` are filters, not search terms. Searching 'free' or 'phone' would match nearly everything.
- Address fields, because postcode search handles location.
- Contact details, IDs and URLs, so a number in the query doesn't match phone numbers.

### Custom ranking

Custom ranking only applies **after every text rule ends in a tie**. It matters most when the search box is empty, and for broad searches like 'support' where many records match equally well.

**How to read a rule:** `asc` means smallest first and `desc` means largest first. For true or false fields, false counts as smaller than true, so `asc` puts false first and `desc` puts true first.

| Order | Rule | Read it as | Result | Why |
|---|---|---|---|---|
| 1 | `asc(isOrganisation)` | `isOrganisation`, false first | **Services first**, organisation records last | People come to find help they can use, not an organisation's profile |
| 2 | `desc(isNational)` | `isNational`, true first | **National services first**, local services after | Without a postcode we don't know where the user is, and national services are open to everyone |
| 3 | `asc(serviceName)` | `serviceName`, A to Z | **Alphabetical** | A stable, predictable order |

**The rules work like sorting a spreadsheet by one column, then the next.** Rule 2 only sorts records that are equal on rule 1, and rule 3 only sorts records that are equal on rules 1 and 2. For example, an empty search returning these four records ranks them:

1. **Cancer information and support line** (Bluegum): a service (rule 1) and national (rule 2)
2. **Cancer support group** (Gumleaf, Ballarat): a service, local, and 'C' comes before 'V' (rule 3)
3. **Volunteer transport to treatment** (Kindred Wheels, Ballarat): a service, local, 'V'
4. **Bluegum Cancer Support**: an organisation record, so last (rule 1), even though it's national

**Why the rules are in this order:** the two true or false rules only have two possible values, so they leave plenty of ties for the next rule. Names are almost all different, so the A to Z rule goes last, because anything after it would rarely apply. Records that tie on all three, such as the 17 'Volunteer transport to treatment' services, have no set order between them. Entering a postcode separates them.

### Replicas

| Replica | Ranking | Use case |
|---|---|---|
| `dev_services_name_asc` | `asc(serviceName)`, then the default rules | 'Sort by: A to Z'. Scanning a list, or finding a service you already know the name of. It also keeps the client's current order available as an option |
| `dev_services_updated_desc` | `desc(lastModifiedDateTime)`, then the default rules | 'Sort by: Recently updated'. Useful for staff and health professionals checking what's changed. The label says 'updated', not 'new', because the date is when the listing was edited |

- Standard replicas. With 183 records, the extra copies cost nothing.
- Searchable attributes and facets are sent to the replicas with `forwardToReplicas`.
- The user picks the index with a 'Sort by' dropdown. Relevance (the main index) is the default.
- Sorting is strict. When the user picks 'A to Z', results are purely A to Z, and the postcode and cancer type boosts no longer apply. The hard filters still do.

### At search time

These are set by the front end on each search, not stored in the index settings. Example for a search filtered to breast cancer and postcode 3350 (Ballarat, VIC), as the search page sends it:

```js
filters:
  '(isNational:true OR state:VIC OR catchmentPostcodes:"3350")' +
  ' AND (isNational:true OR hasCatchmentPostcode:false OR catchmentPostcodes:"3350")',
// From the cancer type refinement (OR within the list), with the catch-all added
facetFilters: [['cancerType:Breast cancer', 'cancerType:All cancers']],
optionalFilters: [
  'catchmentPostcodes:3350<score=2>',
  'isNational:false<score=1>',
  ['cancerType:Breast cancer<score=4>'],
],
```

The cancer type and stage filters go as refinements rather than in `filters`. The logic is the same (the selected values OR the catch-all), but refinements let the lists show counts that ignore their own selections, like any other filter list.

**Hard filters** decide which records show:

- **Postcode:** national services, plus services in the postcode's state, plus services whose catchment includes the postcode. Local services with a catchment only show inside it. The postcode is turned into a state in the front end.
- **Cancer type:** the selected types plus 'All cancers', so general services still show alongside specialist ones.
- **Cancer stage:** the selected stage plus 'All stages'. A filter only, with no boost.

**Optional filters** decide the order. Each matching filter adds its score, and the totals rank results through the `filters` rule:

| | Catchment includes the postcode | Local, same state | National |
|---|---|---|---|
| Specific to the selected cancer type | 7 | 5 | 4 |
| 'All cancers' | 3 | 1 | 0 |

- The postcode boost uses `isNational:false` rather than `state:VIC`, because national records list every state and would match a state boost too.
- Cancer type weighs `<score=4>`, more than the best postcode score (3), so a service for the selected cancer always ranks above a general one. That matches the client's stated intent that cancer type 'prioritises specific matches'.
- Several selected cancer types go in one group, so a record matching two of them doesn't score twice.

**Why cancer type and stage need a custom widget:** a standard `refinementList` filters on exactly the ticked values, so ticking 'Breast cancer' would hide every 'All cancers' service. Both filters need custom logic (add the catch-all, set the boost), which makes them the custom widget built with a connector.

### What the README will explain

1. **Searchable attribute order:** why each attribute sits where it does, especially `organisationName` below the service fields.
2. **What custom ranking does:** it only breaks ties after the text rules, which is why it matters most for empty and broad searches.
3. **National first, unless there's a postcode:** without a postcode, custom ranking puts national services first. With one, the boosts put local services first. That's deliberate: once we know where someone is, nearby services matter more.
4. **Boosts beat attribute order:** in the default ranking, `filters` comes before `attribute`. With a postcode entered, a local service that matches on its organisation name ranks above a national service that matches on its service name. Typo and word matches still come first.
5. **Sorting turns off the boosts:** a sort replica is strictly sorted, by design.

### Open items

- ~~**Test the 'Recently updated' sort** once the replica is live.~~ **Confirmed in step 1.** `lastModifiedDateTime` is a text date, but every record uses the same format, so text order matches date order. The newest listing (24 November) sorts first, and a service updated by `npm run sync:update` jumps to the top. No numeric field needed.
- **Hiding ACCHO records.** The client hides records from Aboriginal community controlled health organisations by default, and only shows them through its 'Who is this for' filter. The capstone leaves this out for now. If the 'Who is this for' filter is built later, add `filterOnly(isAccho)` to the facets and the `isAccho:false` default with it.

### Notes from testing

We tested the ranking against the live index with Algolia's ranking info (`getRankingInfo: true`). The empty search, attribute order, custom ranking ties, postcode and cancer type boosts and both replicas all behaved as this plan describes. Three things worth knowing:

- **The `filters` score in the ranking info includes the hard filters.** Each group in `filters` (the parts joined by AND) adds 1 for every result, because every result has to pass it. With three groups, a national breast cancer service shows 7, not its boost of 4. It's the same 3 for every result, so it never changes the order.
- **`firstMatchedWord` shows which attribute matched.** It's the attribute's position in `searchableAttributes` × 1000: 0 is `serviceName`, 3000 is `organisationName`.
- **Identical service names have no set order on the A to Z replica.** The four 'Aboriginal health worker cancer support' services come back in no particular order, because neither the sort nor custom ranking can tell them apart. A postcode or a fourth rule (`asc(organisationName)`) would separate them.

## Build plan

Four steps, in order. Each one ends with checks that match the training's 'done when' items.

### Step 1: push data and settings

**Goal:** a live index in the sandbox app holding the 183 records, with the settings from this plan and both replicas.

**Before starting:**

- Create `.env.local` from `.env.example` with the sandbox app's App ID, search-only key and admin key, and `VITE_ALGOLIA_INDEX_NAME=dev_services`.

**Files:**

| File | What it does |
|---|---|
| `scripts/lib/algolia.js` | The admin client for scripts, reading `.env.local` (from the training repo) |
| `config/index-settings.js` | Every setting from 'Index settings' and 'Replicas' in one version-controlled file |
| `scripts/settings.js` | Creates the replicas, applies the main index settings (sending the shared ones to the replicas), then sets each replica's ranking. Reads the live settings back to confirm |
| `scripts/push.js` | Pushes `data/services.json` with the API client (`saveObjects`) |
| `scripts/sync/update-service.js` | Partial update (`partialUpdateObject`): one service changes its opening hours and phone number, and its `lastModifiedDateTime` moves to now. Prints the record before and after |
| `scripts/sync/delete-service.js` | A service closes (`deleteObject`). Prints the record count before and after |

**Commands, in the order you run them:**

| Command | What it does |
|---|---|
| `npm run settings` | Applies `config/index-settings.js` |
| `npm run push` | Pushes the records with the API client |
| `npm run sync:update` | Runs the partial update |
| `npm run sync:delete` | Runs the delete |

**Decisions:**

- **Settings go up before records.** `setSettings` creates the index and its replicas, so the first push fills all three at once.
- **Pushing again is safe.** A record with the same `objectID` is replaced, not duplicated. Running `npm run push` after `sync:delete` brings the deleted service back.
- **The update moves the service to the top of 'Recently updated'.** It changes `lastModifiedDateTime`, which shows the sync script and the replica working together.
- **The admin key stays in scripts.** It has no `VITE_` prefix, so Vite never puts it in browser code.

**Done when:**

- The main index and both replicas hold 183 records each
- The dashboard shows the settings from `config/index-settings.js`
- The push works, and the update and delete scripts print their before and after

**What we learnt running it:**

- **Replicas lag behind the main index for a few seconds.** `waitForTask` only waits for the main index, so a check straight after a write can read the replica's old data. The update script waits until the replica's copy of the record matches the main index before reading it.
- **An identical search request can get a cached answer.** Straight after a write, repeating the exact same search returned the old result, while a slightly different request returned the new one. The scripts' checks add a unique tag (`checkSearch` in `scripts/lib/algolia.js`), with analytics off, so every check is a new request.

### Step 2: search UI

**Goal:** the search experience: home page with autocomplete, a full search page and a service page.

**Packages:** `instantsearch.js` and `instantsearch.css`.

**Already built** (tested against the live index):

| File | What it does |
|---|---|
| `src/lib/postcode-state.js` | Turns a postcode into a state, using Australia Post's postcode ranges |
| `src/lib/search-filters.js` | Builds `filters` and `optionalFilters` from a postcode, cancer types and stages, as in 'At search time'. The custom widget uses it |

**Pages** (each one listed in `vite.config.js` so `npm run build` includes it):

| Page | What it has |
|---|---|
| `index.html` (home) | Autocomplete on service names. Picking a service opens its page. Pressing Enter opens the search page with the query |
| `search.html` | The full search page (below) |
| `service.html` | One service's details and contact options, opened as `service.html?objectID=…&queryID=…` |

**Search page widgets:**

| Widget | Notes |
|---|---|
| `searchBox` | |
| `stats` | How many services match |
| `sortBy` | Most relevant (main index), A to Z, Recently updated |
| Custom location and cancer widget | Postcode box, cancer type list and cancer stage list (details below) |
| `refinementList` | `services` (with a search box), `deliveryMethod` and `serviceCost` |
| `currentRefinements` and `clearRefinements` | Hide the automatic 'All cancers' and 'All stages' values, so people only see what they picked |
| `hits` | Each card: service name and organisation (highlighted), description (snippet, 20 words), category tags, 'National' or the town, and a link to the service page |
| `pagination` | |
| `configure` | `hitsPerPage: 10` and `attributesToSnippet: ['description:20']` |

**The custom widget** is built on our own connector, `connectLocationAndCancer` (`src/widgets/connect-location-and-cancer.js`), using `search-filters.js`. The markup is in `src/widgets/location-and-cancer.js`:

- **Cancer type:** the list hides 'All cancers'. Ticking a type also adds 'All cancers' to the filter, so general services stay in the results, and adds the `<score=4>` boost.
- **Cancer stage:** works the same way with 'All stages', without a boost.
- **Postcode:** a valid four-digit postcode sets the location filter and boosts. Clearing the box removes both.
- **One search per change:** the connector changes all of them in one state update.
- **In the URL:** the postcode and ticks are kept under `locationAndCancer`, so reload, the back button and shared links keep them.
- **Kept out of the built-in widgets:** the current refinements and 'Clear these filters' leave `cancerType` and `cancerStage` alone (`excludedAttributes`), because removing one there would skip the catch-all and boost logic. The widget has its own clear button.

**Why our own connector, not `connectRefinementList` and `connectConfigure`:** InstantSearch doesn't batch searches. Every built-in connector's `refine()` sends its own request straight away, so ticking 'Breast cancer' would have sent three (the type, the automatic 'All cancers', the boost), with the results flickering in between. And the default URL routing drops `configure` parameters, so the postcode would have been lost on reload and on the back button. A connector that owns all three filters fixes both.

**The service page** finds its record with a search filtered on `objectID` (the lite client can't fetch a record by ID), sent with `analytics: false`. It shows the full details (description, categories, who it's for, where it's available, hours and cost) and three contact options: Call, Email and Visit website.

**Decisions:**

- **Search-only key in the browser.** Browser code uses the lite client and the search-only key (`VITE_` variables) only.
- **The URL holds the search.** Routing is on, so the query, filters, sort and page are in the URL. Links can be shared and the back button works.
- **The InstantSearch `autocomplete` widget**, as in the training, not the standalone library.
- **Pressing Enter on the home page** opens the search page through the home page's `onStateChange`. In this version of the widget, `getSearchPageURL` only runs when someone picks a recent search. Pressing Enter on typed text only sets the home page's own query, so we catch that and redirect.

**Done when:**

- The search page has a search box, results with highlighting and snippets, refinement lists and pagination
- Autocomplete works on the home page
- The custom widget is built with connectors
- Only the search-only key reaches the browser (checked by searching the built files for the admin key)

**Result:** all done, checked in a headless Chrome run of every page (31 checks, all passing):

- **Home:** typing 'transp' suggests transport services as you type. Pressing Enter opens the search page with the query, and picking a suggestion opens its service page.
- **Search:** 183 services with no filters. The search box highlights matches and the descriptions show as snippets. Page 2 is in the URL, and 'A to Z' sorts strictly.
- **Custom widget:**
  - **Postcode 3350:** 76 services, with the Ballarat catchment service first.
  - **Adding Breast cancer:** 43 services, with the five breast cancer services first.
  - **Cancer stage:** 'Treatment' keeps 'All stages' services in the results.
  - **One search each:** the postcode, a tick and the clear button each send exactly one search request.
  - **URL:** reloading keeps everything, and the back button restores the previous state.
- **Built-in filters:** the 'Type of support' list's search box finds 'Finding somewhere to stay during treatment' for 'stay'.
- **Service page:** shows the details and the Call, Email and Visit website options, and 'Back to results' returns to the same results.
- **Phone width:** no sideways scrolling.
- **Keys:** the admin key appears in none of the built files.

### Step 3: events

**Goal:** click and conversion events tied to the search that led to them, visible in the dashboard.

**Package:** `search-insights`.

**File:** `src/lib/insights.js` sets up `search-insights` once for every page. It uses `useCookie: true` so the anonymous `userToken` stays the same from the search page to the service page. A real site only turns the cookie on after the visitor accepts cookies, and this sandbox assumes they have.

**Events:**

| Page | When | Event | Type | Sent by |
|---|---|---|---|---|
| Search | Results appear | Hits Viewed | View | InstantSearch, automatically |
| Search | A filter is ticked | Filter Applied | Filter click | InstantSearch, automatically, for the built-in filter lists. Our connector sends the same event for cancer type and stage (never for the automatic 'All cancers') |
| Search | A service is opened | Service Clicked | Click after search | `sendEvent` in the hit template |
| Home | Suggestions appear | Hits Viewed | View | The autocomplete widget, automatically |
| Home | A suggestion is clicked | Hit Clicked | Click after search | The autocomplete widget, automatically (its own event name, so not 'Service Clicked') |
| Service | The page loads | Service Viewed | View | `aa` |
| Service | Call, Email or Visit website | Service Contacted | Conversion after search, with the `queryID` from the URL. A plain conversion when the page was opened without one | `aa` |

**Decisions:**

- **Contacting a service is the conversion.** A service finder succeeds when someone gets in touch with help.
- **The `queryID` travels in the service page URL**, so a conversion there credits the search that found the service.
- **The index travels with it.** A `queryID` belongs to the index that ran the search, which is a replica when the results were sorted. The link carries `&index=…`, so the conversion credits the right index.
- **One way per action.** Each action is sent by `sendEvent` or `aa`, never both, so nothing counts twice.
- **No signed-in users.** `authenticatedUserToken` was covered in the training and isn't part of this app.

**Done when:**

- Click and conversion events carry a `queryID` in the Events debugger
- The events show in the dashboard's click and conversion analytics

**Result:** checked in headless Chrome, capturing every event sent to the Insights API (13 checks, all passing, and the API answered 200 to all 23 calls):

- **Search page:** 'Hits Viewed' when results appear. 'Filter Applied' for a built-in list (`deliveryMethod:Phone`) and for the custom widget (`cancerType:Breast cancer`, once, with no automatic 'All cancers').
- **Click to conversion:**
  - **Click:** 'Service Clicked' is a click after search, with the `queryID` and position 1, and InstantSearch doesn't add its default 'Hit Clicked' as well.
  - **Service page:** the URL carries the same `queryID` and the index, and the page sends 'Service Viewed'.
  - **Conversion:** 'Service Contacted' is a conversion after search, with the same `queryID`.
  - **Same user:** the `userToken` is the same on both pages.
- **Sorted A to Z:** the click and the conversion both credit `dev_services_name_asc`.
- **Opened directly:** 'Service Contacted' is a plain conversion, with no `queryID`.
- **Home:** clicking a suggestion sends 'Hit Clicked' with a `queryID`, and the service URL carries it.

**Still to check by hand:** the Events debugger (Data sources > Events in the Algolia dashboard) to see the events arrive, and the click and conversion analytics once Algolia has processed them.

**What we learnt running it:**

- **Filter values are URL-encoded in events.** The Insights API takes `deliveryMethod%3APhone`, not `deliveryMethod:Phone`. InstantSearch encodes them, including the ones our connector sends through `sendEventToInsights`.
- **The autocomplete widget sends its own events:** 'Hits Viewed' for suggestions, and 'Hit Clicked' when one is clicked with the mouse. Its click handler is on the suggestion itself, so picking one with the keyboard sends no click in this version.
- **InstantSearch sends one '__start__' usage event** when it starts. That comes from the insights middleware, not our code, and isn't tied to our index.
- **The stats widget announces the count to screen readers.** It's a visually hidden live region that says '76 results' about 1.4 seconds after a change. Its wording is built in.

### Step 4: README

**Goal:** a README that lets a reviewer run the app and understand the relevance decisions.

**Sections:**

1. What this is
2. Setup and commands, in the order you run them
3. Data (already written)
4. Relevance decisions: searchable attribute order, what custom ranking does, the replicas and the search-time boosts
5. Keeping the index fresh: which script handles which change
6. Events: the events table, and how to check them in the Events debugger
7. Checklist: each training 'done when' item and where the capstone covers it

**Done when:**

- Both capstone 'done when' items can be ticked

## Repo layout when finished

```
aseb-capstone-project/
├── PLAN.md
├── README.md
├── .env.example
├── index.html                 home, with autocomplete
├── search.html                search page
├── service.html               service page
├── vite.config.js
├── config/
│   └── index-settings.js      every index and replica setting
├── data/
│   └── services.json          the dataset
├── scripts/                   run with Node, admin key
│   ├── lib/algolia.js
│   ├── settings.js
│   ├── push.js
│   └── sync/
│       ├── update-service.js
│       └── delete-service.js
└── src/                       runs in the browser, search-only key
    ├── lib/
    │   ├── search-client.js       lite client, search-only key, sort options
    │   ├── urls.js                service page and search page links
    │   ├── html.js                escaping and display helpers
    │   ├── insights.js
    │   ├── search-filters.js      location filter and boosts
    │   └── postcode-state.js
    ├── widgets/
    │   ├── connect-location-and-cancer.js   our connector (search logic)
    │   └── location-and-cancer.js           the custom widget (markup)
    ├── home/main.js
    ├── search/main.js
    ├── service/main.js
    └── style.css
```
