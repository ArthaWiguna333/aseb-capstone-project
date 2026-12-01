import { ALL_CANCERS, ALL_STAGES, withCatchAll, locationAndBoosts } from '../lib/search-filters.js'
import { isValidPostcode, postcodeToState } from '../lib/postcode-state.js'

/**
 * A custom connector for the postcode, cancer type and cancer stage filters.
 *
 * Why not the built-in connectors? Ticking 'Breast cancer' changes three things at once: the cancer
 * type, the automatic 'All cancers' catch-all, and the cancer type boost. Each built-in connector's
 * refine() sends its own search, so that would be three searches with flickering results. This
 * connector owns all three filters and changes them together, so every change is one search.
 *
 * Like the built-in connectors, it handles the search logic and hands the render function what it
 * needs (the selections, the list items with counts, and refine). The markup lives in
 * location-and-cancer.js.
 *
 * Where each filter goes in the search:
 * - cancer type and stage: disjunctive refinements (OR within a list), with the catch-all added.
 *   Disjunctive, so each list's counts ignore its own selections, like a refinementList
 * - postcode: `filters` (who's in) and `optionalFilters` (the order), from search-filters.js
 * - cancer type boost: `optionalFilters`
 *
 * The selections are also kept in the UI state under `locationAndCancer`, so the URL holds them and
 * reloading, the back button and shared links all work.
 *
 * Ticking a cancer type or stage sends a 'Filter Applied' event, like the built-in filter lists.
 */

const TYPE = 'cancerType'
const STAGE = 'cancerStage'
const UI_STATE_KEY = 'locationAndCancer'

// Specific values only. The catch-all is added to the search, never shown or stored
const specificValues = (state, attribute, catchAll) =>
  (state.disjunctiveFacetsRefinements?.[attribute] ?? []).filter((value) => value !== catchAll)

// A 'Filter Applied' event (clickedFilters) for each value being ticked on, the same event and
// payload the built-in filter lists send. sendEventToInsights only sends when events are on, and adds
// the userToken. The automatic catch-all is never sent, because nobody clicked it
function sendFilterEvents(instantSearchInstance, helper, attribute, before, after) {
  for (const value of after.filter((value) => !before.includes(value))) {
    instantSearchInstance.sendEventToInsights({
      insightsMethod: 'clickedFilters',
      widgetType: 'capstone.locationAndCancer',
      eventType: 'click',
      payload: {
        eventName: 'Filter Applied',
        index: helper.lastResults?.index || helper.state.index,
        filters: [`${attribute}:${value}`],
      },
      attribute,
    })
  }
}

export const connectLocationAndCancer = (renderFn, unmountFn = () => {}) => (widgetParams = {}) => {
  // The search state holds the refinements and the filters, but not the postcode as typed, so the
  // connector keeps it. It's set every time the selections are applied
  let postcode = ''
  let refine

  // Turns the selections into search parameters, in one state change
  function applySelections(state, selections) {
    postcode = isValidPostcode(selections.postcode) ? String(selections.postcode).trim() : ''
    const { filters, optionalFilters } = locationAndBoosts({ postcode, cancerTypes: selections.cancerTypes })
    return state
      .addDisjunctiveFacet(TYPE)
      .addDisjunctiveFacet(STAGE)
      .setQueryParameters({
        disjunctiveFacetsRefinements: {
          ...state.disjunctiveFacetsRefinements,
          [TYPE]: withCatchAll(selections.cancerTypes, ALL_CANCERS),
          [STAGE]: withCatchAll(selections.cancerStages, ALL_STAGES),
        },
        filters,
        optionalFilters,
      })
  }

  function selectionsFrom(state) {
    return {
      postcode,
      cancerTypes: specificValues(state, TYPE, ALL_CANCERS),
      cancerStages: specificValues(state, STAGE, ALL_STAGES),
    }
  }

  // List items for the render function: every value with its count, minus the catch-all.
  // Selected values always show, even when the current search leaves them with no results
  function listItems(results, attribute, catchAll, selected) {
    const values = results?.getFacetValues(attribute, { sortBy: ['name:asc'] }) ?? []
    const items = values
      .filter(({ name }) => name !== catchAll)
      .map(({ name, count }) => ({ value: name, label: name, count, isRefined: selected.includes(name) }))
    for (const value of selected) {
      if (!items.some((item) => item.value === value)) items.push({ value, label: value, count: 0, isRefined: true })
    }
    return items
  }

  return {
    $$type: 'capstone.locationAndCancer',

    init(initOptions) {
      renderFn({ ...this.getWidgetRenderState(initOptions), instantSearchInstance: initOptions.instantSearchInstance }, true)
    },

    render(renderOptions) {
      renderFn({ ...this.getWidgetRenderState(renderOptions), instantSearchInstance: renderOptions.instantSearchInstance }, false)
    },

    dispose({ state }) {
      unmountFn()
      return state
        .removeDisjunctiveFacet(TYPE)
        .removeDisjunctiveFacet(STAGE)
        .setQueryParameters({ filters: undefined, optionalFilters: undefined })
    },

    getRenderState(renderState, renderOptions) {
      return { ...renderState, [UI_STATE_KEY]: this.getWidgetRenderState(renderOptions) }
    },

    getWidgetRenderState({ results, helper, state, instantSearchInstance }) {
      // refine({ postcode, cancerTypes, cancerStages }): change any of them, keep the rest, one search.
      // Goes back to page 1, because the results change
      refine ??= (changes) => {
        const current = selectionsFrom(helper.state)
        const next = { ...current, ...changes }
        sendFilterEvents(instantSearchInstance, helper, TYPE, current.cancerTypes, next.cancerTypes)
        sendFilterEvents(instantSearchInstance, helper, STAGE, current.cancerStages, next.cancerStages)
        helper.setState(applySelections(helper.state, next).setPage(0)).search()
      }

      const selections = selectionsFrom(state)
      return {
        postcode: selections.postcode,
        postcodeState: postcodeToState(selections.postcode),
        cancerTypes: listItems(results, TYPE, ALL_CANCERS, selections.cancerTypes),
        cancerStages: listItems(results, STAGE, ALL_STAGES, selections.cancerStages),
        hasSelections: Boolean(selections.postcode || selections.cancerTypes.length || selections.cancerStages.length),
        refine,
        widgetParams,
      }
    },

    // Search state → UI state (and from there the URL). Empty selections leave no trace
    getWidgetUiState(uiState, { searchParameters }) {
      const { [UI_STATE_KEY]: _previous, ...rest } = uiState
      const { postcode: code, cancerTypes, cancerStages } = selectionsFrom(searchParameters)
      const ours = {
        ...(code ? { postcode: code } : {}),
        ...(cancerTypes.length ? { cancerType: cancerTypes } : {}),
        ...(cancerStages.length ? { cancerStage: cancerStages } : {}),
      }
      return Object.keys(ours).length ? { ...rest, [UI_STATE_KEY]: ours } : rest
    },

    // UI state (from the URL, the back button or setUiState) → search state
    getWidgetSearchParameters(searchParameters, { uiState }) {
      const ours = uiState[UI_STATE_KEY] ?? {}
      return applySelections(searchParameters, {
        postcode: ours.postcode ?? '',
        cancerTypes: [].concat(ours.cancerType ?? []),
        cancerStages: [].concat(ours.cancerStage ?? []),
      })
    },
  }
}
