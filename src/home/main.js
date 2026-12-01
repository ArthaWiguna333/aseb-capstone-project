import instantsearch from 'instantsearch.js'
import { autocomplete } from 'instantsearch.js/es/widgets'
import 'instantsearch.css/themes/nova.css'
import '../style.css'
import { searchClient, indexName } from '../lib/search-client.js'
import { serviceUrl, searchPageUrl } from '../lib/urls.js'
import { whereText } from '../lib/html.js'
import { aa } from '../lib/insights.js'

// The InstantSearch autocomplete widget, as in the training: search as you type, with the top
// services in a dropdown. It's the only widget on this page, so this page has no results of its own
const search = instantsearch({
  indexName,
  searchClient,
  // Events on: suggestions come with a queryID, and clicking one sends a 'Hit Clicked' event (the
  // autocomplete widget sends it by itself)
  insights: { insightsClient: aa },
  // Pressing Enter on typed text (with no suggestion highlighted) sets this page's query. This page
  // has no results to show, so we open the search page with that query instead. An empty query
  // (the autocomplete's clear button) just carries on as normal
  onStateChange({ uiState, setUiState }) {
    const query = uiState[indexName]?.query
    if (query) window.location.href = searchPageUrl(query)
    else setUiState(uiState)
  },
})

search.addWidgets([
  autocomplete({
    container: '#autocomplete',
    placeholder: 'Search services, for example transport or counselling',
    showRecent: true,
    // Picking a recent search opens the search page with it
    getSearchPageURL: (nextUiState) => searchPageUrl(nextUiState.query),
    indices: [
      {
        indexName,
        // Picking a service opens its page. The widget doesn't pass its index name to getURL, so we add
        // it, for the service page's conversion event
        getURL: (item) => serviceUrl({ ...item, __index: indexName }),
        getQuery: (item) => item.serviceName, // text put in the box when an item is highlighted
        searchParameters: { hitsPerPage: 5 },
        templates: {
          header: (_, { html }) => html`<span>Services</span>`,
          item: ({ item, onSelect }, { html, components }) => html`
            <div class="suggestion" onClick=${onSelect}>
              <span class="suggestion__name">${components.Highlight({ hit: item, attribute: 'serviceName' })}</span>
              <span class="suggestion__meta">${item.organisationName} · ${whereText(item)}</span>
            </div>
          `,
          noResults: (_, { html }) => html`<span>No services found. Press Enter to search anyway.</span>`,
        },
      },
    ],
  }),
])

search.start()
