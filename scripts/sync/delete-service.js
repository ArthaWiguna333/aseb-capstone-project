import { client, indexName, showRecord, countRecords } from '../lib/algolia.js'

// Sync demo: a service closes, so the CMS unpublishes it and Algolia deletes its record.
// The replicas drop it too. Run `npm run push` afterwards to bring it back

const objectID = '10170' // Swanview Cancer Care: Wig and headwear library (Perth)
const fields = ['serviceName', 'organisationName']

console.log(`Records before: ${await countRecords()}`)
await showRecord('Before', objectID, fields)

const { taskID } = await client.deleteObject({ indexName, objectID })
await client.waitForTask({ indexName, taskID })

console.log(`\nRecords after: ${await countRecords()}`)
await showRecord('After', objectID, fields)
