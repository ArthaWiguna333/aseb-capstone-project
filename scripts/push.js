import { readFile } from 'node:fs/promises'
import { client, indexName, waitUntil } from './lib/algolia.js'
import { replicas, replicaName } from '../config/index-settings.js'

// Pushes data/services.json to the main index with the API client. The replicas copy the records
// from the main index by themselves, so we never push to them
const services = JSON.parse(await readFile(new URL('../data/services.json', import.meta.url), 'utf8'))

// saveObjects adds new records and replaces any record with the same objectID, so running it again
// is safe: no duplicates, and anything a sync script changed or deleted goes back to the file's version.
// v5 has no initIndex, so indexName goes into every call
const responses = await client.saveObjects({ indexName, objects: services, waitForTasks: true })
console.log(`Pushed ${services.length} records to "${indexName}" in ${responses.length} batch(es)`)

// Confirm every index holds the records. listIndices reports each index's record count. A search
// straight after creating a replica can briefly return a stale count, so we don't rely on one here
const names = [indexName, ...Object.keys(replicas).map((key) => replicaName(indexName, key))]
const counts = await waitUntil(async () => {
  const { items } = await client.listIndices()
  const value = names.map((name) => [name, items.find((item) => item.name === name)?.entries ?? 0])
  return { done: value.every(([, entries]) => entries === services.length), value }
})
for (const [name, entries] of counts) console.log(`  ${name}: ${entries} records`)
