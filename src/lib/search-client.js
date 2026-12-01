import { liteClient as algoliasearch } from 'algoliasearch/lite'
import { replicaName } from '../../config/index-settings.js'

export const appId = import.meta.env.VITE_ALGOLIA_APP_ID
export const searchKey = import.meta.env.VITE_ALGOLIA_SEARCH_KEY
export const indexName = import.meta.env.VITE_ALGOLIA_INDEX_NAME

if (!appId || !searchKey || !indexName) {
  const message =
    'Missing VITE_ALGOLIA_APP_ID, VITE_ALGOLIA_SEARCH_KEY or VITE_ALGOLIA_INDEX_NAME in .env.local. Restart npm run dev after adding them.'
  const error = document.createElement('p')
  error.className = 'error'
  error.textContent = message
  document.body.prepend(error)
  throw new Error(message)
}

// Browser code only ever gets the lite client and the search-only key.
// The admin key stays in scripts/ (Node), and has no VITE_ prefix so Vite can't expose it
export const searchClient = algoliasearch(appId, searchKey)

// The 'Sort by' options: the main index (relevance) and the two replicas from config/index-settings.js
export const sortOptions = [
  { label: 'Most relevant', value: indexName },
  { label: 'A to Z', value: replicaName(indexName, 'name_asc') },
  { label: 'Recently updated', value: replicaName(indexName, 'updated_desc') },
]
