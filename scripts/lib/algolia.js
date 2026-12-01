import { algoliasearch } from 'algoliasearch'

const appId = process.env.VITE_ALGOLIA_APP_ID
const adminKey = process.env.ALGOLIA_ADMIN_KEY
export const indexName = process.env.VITE_ALGOLIA_INDEX_NAME

if (!appId || !adminKey || !indexName) {
  console.error('Missing VITE_ALGOLIA_APP_ID, ALGOLIA_ADMIN_KEY or VITE_ALGOLIA_INDEX_NAME in .env.local')
  process.exit(1)
}

// Admin key: scripts only, never browser code
export const client = algoliasearch(appId, adminKey)

// Prints one record (or "not found"), so each script can show before and after
export async function showRecord(label, objectID, attributesToRetrieve) {
  try {
    const record = await client.getObject({ indexName, objectID, attributesToRetrieve })
    console.log(`${label}:`, record)
  } catch (error) {
    if (error.status !== 404) throw error
    console.log(`${label}: ${objectID} not found`)
  }
}

// Search for checks in scripts. In our tests, Algolia answered a request identical to an earlier one
// with the earlier (cached) result for a short while after a write, so a before-and-after check saw
// stale data. A unique tag makes every check a new request. analytics: false keeps these checks,
// and the tag, out of search analytics
export function checkSearch(name, searchParams) {
  return client.searchSingleIndex({
    indexName: name,
    searchParams: { analytics: false, analyticsTags: [`check-${Date.now()}-${Math.random()}`], ...searchParams },
  })
}

// Total records in an index (an empty query matches everything)
export async function countRecords(name = indexName) {
  const { nbHits } = await checkSearch(name, { query: '', hitsPerPage: 0 })
  return nbHits
}

// Replicas copy each change from the main index a moment after it lands, so a check made straight
// after a write can see the old state. This retries for a few seconds until the check passes
export async function waitUntil(check, { tries = 10, delayMs = 1000 } = {}) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    const result = await check()
    if (result.done) return result.value
    if (attempt < tries) await new Promise((resolve) => setTimeout(resolve, delayMs))
    else return result.value
  }
}
