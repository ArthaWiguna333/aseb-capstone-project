// Every index setting for the capstone, in one version-controlled file. scripts/settings.js applies
// it with `npm run settings`. PLAN.md (Relevance) explains the reasoning behind each setting

// Algolia's default ranking rules. Text relevance first, custom ranking last
export const DEFAULT_RANKING = ['typo', 'geo', 'words', 'filters', 'proximity', 'attribute', 'exact', 'custom']

// Main index. settings.js also sends these to the replicas (forwardToReplicas), so every index
// searches and filters the same way
export const mainSettings = {
  // Order = priority: a match in a higher attribute ranks above a match in a lower one.
  // unordered(...) ignores where in the attribute the match is
  searchableAttributes: [
    'unordered(serviceName)', // 1. what the service is called
    'unordered(services)', // 2. what kind of help it gives
    'unordered(cancerType)', // 3. which cancers it's for
    'unordered(organisationName)', // 4. who runs it (generic words like 'Cancer Support', so below the service fields)
    'unordered(description)', // 5. long text, a catch-all
  ],

  // Algolia can only filter, count or boost on attributes listed here.
  // searchable(...) adds a search box to the filter. filterOnly(...) filters without counting,
  // for attributes used in filters and boosts but never shown as a filter
  attributesForFaceting: [
    'searchable(services)',
    'cancerType',
    'cancerStage',
    'deliveryMethod',
    'serviceCost',
    'filterOnly(state)',
    'filterOnly(isNational)',
    'filterOnly(hasCatchmentPostcode)',
    'filterOnly(catchmentPostcodes)',
  ],

  // Only breaks ties after every text rule. Each rule only sorts records still equal on the ones above
  customRanking: [
    'asc(isOrganisation)', // false first: services before organisation records
    'desc(isNational)', // true first: national services before local ones
    'asc(serviceName)', // A to Z, last because names rarely tie
  ],
}

// Each replica is the main index with a different ranking: a sort the user picks from 'Sort by'.
// The key becomes the end of the replica's name (dev_services_name_asc, dev_services_updated_desc).
// The sort comes before every other rule, so results are strictly sorted and search-time boosts
// no longer change the order
export const replicas = {
  name_asc: { ranking: ['asc(serviceName)', ...DEFAULT_RANKING] },
  updated_desc: { ranking: ['desc(lastModifiedDateTime)', ...DEFAULT_RANKING] },
}

export const replicaName = (indexName, key) => `${indexName}_${key}`
