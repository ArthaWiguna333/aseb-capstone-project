// Turns an Australian postcode into its state, using Australia Post's postcode ranges.
// A handful of postcodes near borders also cover towns in a neighbouring state (0872 covers remote
// communities in NT, SA and WA, for example). For those we use the range's main state

const RANGES = [
  ['ACT', 200, 299],
  ['ACT', 2600, 2618],
  ['ACT', 2900, 2920],
  ['NSW', 1000, 2599],
  ['NSW', 2619, 2899],
  ['NSW', 2921, 2999],
  ['NT', 800, 999],
  ['QLD', 4000, 4999],
  ['QLD', 9000, 9999],
  ['SA', 5000, 5999],
  ['TAS', 7000, 7999],
  ['VIC', 3000, 3999],
  ['VIC', 8000, 8999],
  ['WA', 6000, 6999],
]

// Four digits, as typed (NT postcodes start with 0, so keep it as text)
export function isValidPostcode(value) {
  return /^\d{4}$/.test(String(value ?? '').trim())
}

// 'VIC' for '3350', or undefined when the postcode isn't valid or isn't in any range
export function postcodeToState(postcode) {
  if (!isValidPostcode(postcode)) return undefined
  const number = Number(String(postcode).trim())
  return RANGES.find(([, from, to]) => number >= from && number <= to)?.[0]
}
