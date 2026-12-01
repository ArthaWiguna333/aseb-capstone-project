import { client, indexName } from './lib/algolia.js'
import { DEFAULT_RANKING, mainSettings, replicas, replicaName } from '../config/index-settings.js'

// Applies config/index-settings.js to the main index and its replicas. Safe to run again:
// setSettings only changes the settings we send, and the values are the same each time

const replicaNames = Object.keys(replicas).map((key) => replicaName(indexName, key))

async function apply(name, indexSettings, forwardToReplicas = false) {
  const { taskID } = await client.setSettings({ indexName: name, indexSettings, forwardToReplicas })
  await client.waitForTask({ indexName: name, taskID })
}

// 1. Listing the replicas on the main index is what creates them. The main index keeps the default
//    ranking (relevance). This call isn't forwarded, so the replicas keep their own ranking
await apply(indexName, { replicas: replicaNames, ranking: DEFAULT_RANKING })

// 2. Searchable attributes, facets and custom ranking, on the main index and (forwarded) every replica
await apply(indexName, mainSettings, true)

// 3. Each replica's sort
for (const [key, settings] of Object.entries(replicas)) {
  await apply(replicaName(indexName, key), settings)
}

// Read the live settings back from Algolia to confirm what's live
for (const name of [indexName, ...replicaNames]) {
  const live = await client.getSettings({ indexName: name })
  console.log(`\n${name}${live.primary ? ` (replica of ${live.primary})` : ''}`)
  console.log(`  ranking:               ${live.ranking.join(', ')}`)
  console.log(`  customRanking:         ${live.customRanking.join(', ')}`)
  console.log(`  searchableAttributes:  ${live.searchableAttributes.join(', ')}`)
  console.log(`  attributesForFaceting: ${live.attributesForFaceting.join(', ')}`)
  if (live.replicas?.length) console.log(`  replicas:              ${live.replicas.join(', ')}`)
}
