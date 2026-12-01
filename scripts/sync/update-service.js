import { client, indexName, showRecord, checkSearch, waitUntil } from '../lib/algolia.js'
import { replicaName } from '../../config/index-settings.js'

// Sync demo: a service changes its opening hours and phone number in the CMS, and the CMS sends
// only the changed fields to Algolia. Run `npm run push` afterwards to put the original record back

const objectID = '10141' // Kindred Wheels Volunteer Transport: Volunteer transport to treatment (Ballarat)
const fields = ['serviceName', 'organisationName', 'operatingHours', 'phone', 'lastModifiedDateTime']
const recentlyUpdated = replicaName(indexName, 'updated_desc')

async function topOfRecentlyUpdated() {
  const { hits } = await checkSearch(recentlyUpdated, { query: '', hitsPerPage: 1, attributesToRetrieve: fields })
  return hits[0]
}
const describe = (hit) => `${hit.serviceName} (${hit.organisationName}), updated ${hit.lastModifiedDateTime}`

// The replica copies each change a moment after the main index gets it (for example, straight after
// `npm run push`). Wait until its copy of the record matches before reading the replica
async function waitForReplica() {
  const lastModified = async (name) =>
    (await client.getObject({ indexName: name, objectID, attributesToRetrieve: ['lastModifiedDateTime'] })).lastModifiedDateTime
  const expected = await lastModified(indexName)
  await waitUntil(async () => ({ done: (await lastModified(recentlyUpdated)) === expected }))
}

await waitForReplica()
await showRecord('Before', objectID, fields)
console.log(`Top of 'Recently updated' before: ${describe(await topOfRecentlyUpdated())}\n`)

// partialUpdateObject only changes the attributes we send, and everything else in the record stays.
// saveObject would replace the whole record, removing every attribute we didn't send.
// createIfNotExists: false stops it creating a half-empty record if the service was deleted.
// Like a CMS, we also stamp the edit time, which moves the service to the top of 'Recently updated'
const { taskID } = await client.partialUpdateObject({
  indexName,
  objectID,
  attributesToUpdate: {
    operatingHours: 'Bookings Monday to Saturday, 8am to 4pm',
    phone: '(03) 5550 9001', // still in the range the ACMA sets aside for fiction
    lastModifiedDateTime: new Date().toISOString().replace('Z', '+00:00'),
  },
  createIfNotExists: false,
})
await client.waitForTask({ indexName, taskID })

await showRecord('After', objectID, fields)

// The replica picks up the change a moment later
const top = await waitUntil(async () => {
  const hit = await topOfRecentlyUpdated()
  return { done: hit.objectID === objectID, value: hit }
})
console.log(`Top of 'Recently updated' after: ${describe(top)}`)
