import instantsearch from 'instantsearch.js'
import {
  configure,
  searchBox,
  stats,
  sortBy,
  refinementList,
  currentRefinements,
  clearRefinements,
  hits,
  pagination,
} from 'instantsearch.js/es/widgets'
import 'instantsearch.css/themes/nova.css'
import '../style.css'
import { searchClient, indexName, sortOptions } from '../lib/search-client.js'
import { serviceUrl } from '../lib/urls.js'
import { whereText } from '../lib/html.js'
import { ALL_CANCERS } from '../lib/search-filters.js'
import { aa } from '../lib/insights.js'
import { locationAndCancer } from '../widgets/location-and-cancer.js'

// routing: true keeps the search in the URL (query, filters, sort, page), so links can be shared and
// the back button works. The home page sends searches here in the same format.
//
// insights turns on events: every search asks for a queryID (clickAnalytics) and sends the userToken,
// and InstantSearch sends the default events by itself: 'Hits Viewed' when results appear, and
// 'Filter Applied' when a filter list value is ticked. insightsClient: aa makes it use our copy of
// search-insights (with the cookie on) instead of loading its own
const search = instantsearch({ indexName, searchClient, routing: true, insights: { insightsClient: aa } })

// The custom widget manages cancerType and cancerStage itself (with the automatic 'All cancers' and
// 'All stages'), so the built-in current refinements and clear button leave them alone
const managedByCustomWidget = ['query', 'cancerType', 'cancerStage']

search.addWidgets([
  // Search parameters with no UI
  configure({
    hitsPerPage: 10,
    attributesToSnippet: ['description:20'],
    snippetEllipsisText: '…',
  }),

  searchBox({
    container: '#searchbox',
    placeholder: 'Search by service, type of support, cancer type or organisation',
  }),

  stats({
    container: '#stats',
    templates: {
      text: ({ nbHits }, { html }) => html`${nbHits.toLocaleString('en-AU')} ${nbHits === 1 ? 'service' : 'services'}`,
    },
  }),

  // Each option is a different index: the main index (relevance) or one of the sort replicas
  sortBy({
    container: '#sort-by',
    items: sortOptions,
  }),

  // Our custom widget, built on our own connector (src/widgets/connect-location-and-cancer.js)
  locationAndCancer({ container: '#location-and-cancer' }),

  // searchable(services) in attributesForFaceting is what makes the search box in this list work
  refinementList({
    container: '#services-list',
    attribute: 'services',
    searchable: true,
    searchablePlaceholder: 'Search types of support',
    showMore: true,
    limit: 8,
    showMoreLimit: 30,
  }),

  refinementList({
    container: '#delivery-list',
    attribute: 'deliveryMethod',
  }),

  refinementList({
    container: '#cost-list',
    attribute: 'serviceCost',
  }),

  // The filters that are on, each with its own remove button
  currentRefinements({
    container: '#current-refinements',
    excludedAttributes: managedByCustomWidget,
  }),

  clearRefinements({
    container: '#clear-refinements',
    excludedAttributes: managedByCustomWidget,
    templates: { resetLabel: 'Clear these filters' },
  }),

  hits({
    container: '#hits',
    // Note which index ran the search (the main index or a sort replica), so the service page link
    // can send it with the queryID
    transformItems: (items, { results }) => items.map((item) => ({ ...item, __index: results.index })),
    templates: {
      // Highlight shows the whole value with matches marked (short fields). Snippet shows only the
      // words around the match (the long description)
      item: (hit, { html, components, sendEvent }) => {
        const specificCancers = hit.cancerType.filter((type) => type !== ALL_CANCERS)
        // sendEvent('click', ...) sends clickedObjectIDsAfterSearch with the hit's queryID and position.
        // It still arrives after the page changes, because events go out as beacons. onAuxClick covers
        // middle-clicks (open in a new tab). Because we send our own click, InstantSearch skips its
        // default 'Hit Clicked' for the same click
        const sendClick = () => sendEvent('click', hit, 'Service Clicked')
        return html`
          <article class="service-hit">
            <h3 class="service-hit__title">
              <a href=${serviceUrl(hit)} onClick=${sendClick} onAuxClick=${sendClick}>
                ${components.Highlight({ hit, attribute: 'serviceName' })}
              </a>
            </h3>
            <p class="service-hit__meta">
              ${hit.isOrganisation ? html`<span class="service-hit__badge">Organisation</span>` : ''}
              ${components.Highlight({ hit, attribute: 'organisationName' })}
              <span aria-hidden="true"> · </span>
              ${whereText(hit)}
            </p>
            <p class="service-hit__description">${components.Snippet({ hit, attribute: 'description' })}</p>
            <ul class="service-hit__tags">
              ${hit.services.map((service) => html`<li>${service}</li>`)}
              ${specificCancers.length ? html`<li class="service-hit__tag--cancer">${specificCancers.join(', ')}</li>` : ''}
            </ul>
          </article>
        `
      },
      empty: (results, { html }) =>
        html`<p>No services found${results.query ? html` for '${results.query}'` : ''}. Try fewer filters or a different search.</p>`,
    },
  }),

  pagination({
    container: '#pagination',
  }),
])

search.start()
