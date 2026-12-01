import { indexName } from './search-client.js'

// The service page link for a result. The queryID (from a search with events on) lets a conversion on
// the service page credit the search that found it. The index goes with it, because a queryID belongs
// to the index that ran the search: a replica when the results were sorted A to Z, for example
export function serviceUrl(hit) {
  const params = new URLSearchParams({ objectID: hit.objectID })
  const searchedIndex = hit.__index ?? hit.__indexName
  if (hit.__queryID) {
    params.set('queryID', hit.__queryID)
    if (searchedIndex) params.set('index', searchedIndex)
  }
  return `/service.html?${params}`
}

// The search page with a query, in the URL format InstantSearch's routing reads
// (dev_services[query]=transport)
export function searchPageUrl(query = '') {
  if (!query) return '/search.html'
  return `/search.html?${new URLSearchParams({ [`${indexName}[query]`]: query })}`
}
