import '../style.css'
import { searchClient, indexName } from '../lib/search-client.js'
import { whereText } from '../lib/html.js'
import { ALL_CANCERS, ALL_STAGES } from '../lib/search-filters.js'
import { aa } from '../lib/insights.js'

// Search results link here with ?objectID=…&queryID=…&index=…. queryID and index are missing when
// someone opens the page directly (a bookmark or a shared link)
const params = new URLSearchParams(window.location.search)
const objectID = params.get('objectID')
const queryID = params.get('queryID')
// The index that ran the search the queryID came from (a sort replica, for example)
const searchedIndex = params.get('index') || indexName

const message = document.querySelector('#service-message')

// Coming from the search page? Go back to the same results (query, filters and page) instead of a fresh search
const backLink = document.querySelector('#back-link')
if (document.referrer && new URL(document.referrer).pathname === '/search.html') {
  backLink.addEventListener('click', (event) => {
    event.preventDefault()
    window.history.back()
  })
}

// The lite client can't fetch one record by its ID, so we search with a filter on objectID.
// analytics: false stops this lookup counting as a user search in Analytics
async function fetchService(id) {
  const { results } = await searchClient.searchForHits({
    requests: [
      {
        indexName,
        filters: `objectID:"${id.replaceAll('"', '\\"')}"`,
        hitsPerPage: 1,
        analytics: false,
      },
    ],
  })
  return results[0].hits[0]
}

// ── Building the page (textContent, never innerHTML, so nothing in a record can inject markup) ──

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

const list = (values) => values.join(', ')
const withoutCatchAll = (values, catchAll) => values.filter((value) => value !== catchAll)

function addDetail(label, value) {
  if (!value) return
  const details = document.querySelector('#service-details')
  details.append(element('dt', label), element('dd', value))
}

function where(service) {
  if (service.isNational) return 'Available anywhere in Australia'
  const address = [service.addressLine1, service.addressLine2, service.addressCity, service.addressState, service.addressPostcode]
    .filter(Boolean)
    .join(', ')
  return service.hasCatchmentPostcode
    ? `${address}. Covers postcodes ${list(service.catchmentPostcodes)}`
    : `${address}. Covers ${service.addressState}`
}

// ['Phone', 'Email', 'Online form'] → 'phone, email or online form'
function orList(values) {
  const lower = values.map((value) => value.toLowerCase())
  return lower.length <= 1 ? lower.join('') : `${lower.slice(0, -1).join(', ')} or ${lower.at(-1)}`
}

function referral(service) {
  const parts = []
  if (service.selfReferralMethod.length) parts.push(`Refer yourself by ${orList(service.selfReferralMethod)}.`)
  if (service.hcpReferralMethod.length) parts.push(`Health professionals can refer by ${orList(service.hcpReferralMethod)}.`)
  return parts.join(' ')
}

function showService(service) {
  document.title = `${service.serviceName} | Service finder`
  document.querySelector('#service-name').textContent = service.serviceName
  document.querySelector('#service-meta').textContent = service.isOrganisation
    ? `Organisation · ${whereText(service)}`
    : `${service.organisationName} · ${whereText(service)}`
  document.querySelector('#service-description').textContent = service.description

  // Contact options. Using any of them is the conversion (see sendContacted below)
  const contact = document.querySelector('#service-contact')
  contact.append(
    element('a', `Call ${service.phone}`, { class: 'button', href: `tel:${service.phone.replace(/[^\d+]/g, '')}` }),
    element('a', 'Email', { class: 'button', href: `mailto:${service.email}` }),
    element('a', 'Visit website', { class: 'button', href: service.website, target: '_blank', rel: 'noopener' }),
  )
  for (const link of contact.querySelectorAll('a')) {
    link.addEventListener('click', sendContacted)
    link.addEventListener('auxclick', sendContacted) // middle-click on 'Visit website'
  }

  const cancerTypes = withoutCatchAll(service.cancerType, ALL_CANCERS)
  const cancerStages = withoutCatchAll(service.cancerStage, ALL_STAGES)
  addDetail('Types of support', list(service.services))
  addDetail('Cancer types', cancerTypes.length ? list(cancerTypes) : 'All cancers')
  addDetail('Stage of cancer', cancerStages.length ? list(cancerStages) : 'All stages')
  addDetail('Who it’s for', list([...service.eligibility, ...service.targetPopulation]))
  addDetail('How it’s delivered', list(service.deliveryMethod))
  addDetail('Cost', list(service.serviceCost))
  addDetail('Opening hours', service.operatingHours)
  addDetail('Where', where(service))
  addDetail('Languages', list(service.languagesOffered))
  addDetail('Language support', list(service.languageSupport))
  addDetail('Accessibility', list(service.accessibilityInfo))
  addDetail('How to get referred', referral(service))

  message.hidden = true
  document.querySelector('#service').hidden = false
}

// ── Events ─────────────────────────────────────────────────
// Outside InstantSearch there's no sendEvent, so we call aa (search-insights) and pass every field.
// The userToken comes from the cookie set on the search page (useCookie in insights.js)

// A view: the page was seen. Views feed Personalization and Recommend, not search analytics, so no queryID
function sendViewed() {
  aa('viewedObjectIDs', { index: indexName, eventName: 'Service Viewed', objectIDs: [objectID] })
}

// The conversion: someone used Call, Email or Visit website. With a queryID from the search results,
// it's a conversion after search, which counts towards that search's conversion rate. Without one
// (a bookmark or a shared link), it's a plain conversion, which still feeds Personalization and Recommend
function sendContacted() {
  if (queryID) {
    aa('convertedObjectIDsAfterSearch', {
      index: searchedIndex,
      eventName: 'Service Contacted',
      queryID,
      objectIDs: [objectID],
    })
  } else {
    aa('convertedObjectIDs', { index: indexName, eventName: 'Service Contacted', objectIDs: [objectID] })
  }
}

if (!objectID) {
  message.textContent = 'No service selected. Go back to the results and pick one.'
} else {
  try {
    const service = await fetchService(objectID)
    if (service) {
      showService(service)
      sendViewed()
    } else {
      message.textContent = 'This service could not be found. It may have closed.'
    }
  } catch (error) {
    console.error(error)
    message.textContent = 'Something went wrong loading this service. Please try again.'
  }
}
