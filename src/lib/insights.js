import aa from 'search-insights'
import { appId, searchKey } from './search-client.js'

// One copy of search-insights for every page that sends events. The search and home pages hand it to
// InstantSearch (insights: { insightsClient: aa }), and the service page calls it directly.
//
// useCookie keeps the same anonymous userToken (in the _ALGOLIA cookie) when someone goes from the
// search page to a service page. Without it, each page load is a new user, and a conversion on the
// service page wouldn't match the user who searched. A real site only turns the cookie on after the
// visitor accepts cookies. This sandbox assumes they have
aa('init', { appId, apiKey: searchKey, useCookie: true })

// Also on window.aa, so we can try calls by hand in the browser console
window.aa = aa

export { aa }
