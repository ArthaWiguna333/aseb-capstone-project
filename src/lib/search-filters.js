import { isValidPostcode, postcodeToState } from './postcode-state.js'

// Search-time rules for the postcode and cancer details. The custom widget
// (src/widgets/connect-location-and-cancer.js) applies them. PLAN.md ('At search time') explains the
// logic and the scores

export const ALL_CANCERS = 'All cancers'
export const ALL_STAGES = 'All stages'

// optionalFilters scores. A record's matching scores add up, and higher totals rank first
export const SCORES = {
  catchment: 2, // its catchment includes the postcode
  local: 1, // a local service (only sent when there's a postcode)
  cancerType: 4, // made for a selected cancer type. More than the best location total (3)
}

// Values in `filters` go in double quotes, so leading zeros ('0800') are kept as text
const quoted = (value) => `"${String(value).replaceAll('"', '\\"')}"`

// The values to refine a field with a catch-all on: the selected values plus the catch-all, so general
// services ('All cancers') stay in the results alongside specific ones. Nothing selected, no filter
export function withCatchAll(selected, catchAll) {
  const specific = selected.filter((value) => value !== catchAll)
  return specific.length ? [...specific, catchAll] : []
}

/**
 * The location filter and the boosts, as search parameters. Each one is undefined when there's
 * nothing to send, so a search with no postcode and no cancer type is plain relevance.
 *
 * filters          which records show (in or out)
 * optionalFilters  the order (bonus scores, nothing is removed)
 */
export function locationAndBoosts({ postcode = '', cancerTypes = [] } = {}) {
  const filters = []
  const optionalFilters = []

  // ── Location ──────────────────────────────────────────
  const code = String(postcode).trim()
  if (isValidPostcode(code)) {
    const state = postcodeToState(code)
    if (state) {
      // National, or in this state, or covering this postcode...
      filters.push(`(isNational:true OR state:${state} OR catchmentPostcodes:${quoted(code)})`)
      // ...and a local service with a catchment must cover this postcode
      filters.push(`(isNational:true OR hasCatchmentPostcode:false OR catchmentPostcodes:${quoted(code)})`)
    } else {
      // Unknown state: national services, plus any service covering this exact postcode
      filters.push(`(isNational:true OR catchmentPostcodes:${quoted(code)})`)
    }
    // Catchment 2 + local 1 = 3, local in the state 1, national 0. We boost isNational:false rather
    // than the state, because national records list every state and would match a state boost too
    optionalFilters.push(`catchmentPostcodes:${code}<score=${SCORES.catchment}>`)
    optionalFilters.push(`isNational:false<score=${SCORES.local}>`)
  }

  // ── Cancer type boost ─────────────────────────────────
  // One group (an inner array is OR), so a record matching two selected types scores once
  const types = cancerTypes.filter((type) => type !== ALL_CANCERS)
  if (types.length) {
    optionalFilters.push(types.map((type) => `cancerType:${type}<score=${SCORES.cancerType}>`))
  }

  return {
    filters: filters.length ? filters.join(' AND ') : undefined,
    optionalFilters: optionalFilters.length ? optionalFilters : undefined,
  }
}
