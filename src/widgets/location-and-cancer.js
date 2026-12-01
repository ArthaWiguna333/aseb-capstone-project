import { connectLocationAndCancer } from './connect-location-and-cancer.js'
import { isValidPostcode } from '../lib/postcode-state.js'
import { escapeHtml } from '../lib/html.js'

// The custom widget: a postcode box plus cancer type and cancer stage checkbox lists.
// connect-location-and-cancer.js does the search logic. This file only draws it and passes clicks
// to refine(). The lists reuse the RefinementList class names, so the theme styles them like the
// other filters

// The cancer journey order reads better than A to Z for stages
const STAGE_ORDER = ['Might have cancer', 'Diagnosis', 'Treatment', 'Recovery/post treatment', 'Advanced cancer']

function listMarkup(name, items) {
  if (!items.length) return '<p class="location-and-cancer__empty">No options for this search</p>'
  return `
    <ul class="ais-RefinementList-list">
      ${items
        .map(
          ({ value, label, count, isRefined }) => `
        <li class="ais-RefinementList-item ${isRefined ? 'ais-RefinementList-item--selected' : ''}">
          <label class="ais-RefinementList-label">
            <input class="ais-RefinementList-checkbox" type="checkbox" name="${name}" value="${escapeHtml(value)}" ${isRefined ? 'checked' : ''} />
            <span class="ais-RefinementList-labelText">${escapeHtml(label)}</span>
            <span class="ais-RefinementList-count">${count}</span>
          </label>
        </li>`,
        )
        .join('')}
    </ul>`
}

function render(renderOptions, isFirstRender) {
  const { postcode, postcodeState, cancerTypes, cancerStages, hasSelections, refine, widgetParams } = renderOptions
  const container = document.querySelector(widgetParams.container)

  // Event handlers are added once, and read the latest render options when they run
  container.latest = renderOptions

  if (isFirstRender) {
    container.innerHTML = `
      <div class="location-and-cancer">
        <form class="location-and-cancer__postcode" novalidate>
          <label for="postcode">Your postcode</label>
          <div class="location-and-cancer__postcode-row">
            <input id="postcode" class="ais-SearchBox-input" name="postcode" inputmode="numeric" maxlength="4" autocomplete="postal-code" placeholder="For example 3350" />
            <button type="submit">Apply</button>
          </div>
          <p class="location-and-cancer__message" aria-live="polite"></p>
        </form>
        <fieldset class="ais-RefinementList" data-list="cancerTypes">
          <legend>Cancer type</legend>
          <div class="location-and-cancer__list"></div>
        </fieldset>
        <fieldset class="ais-RefinementList" data-list="cancerStages">
          <legend>Cancer stage</legend>
          <div class="location-and-cancer__list"></div>
        </fieldset>
        <button type="button" class="location-and-cancer__clear">Clear postcode and cancer details</button>
      </div>`

    const form = container.querySelector('form')
    const input = container.querySelector('#postcode')
    const message = container.querySelector('.location-and-cancer__message')

    form.addEventListener('submit', (event) => {
      event.preventDefault()
      const value = input.value.trim()
      if (value && !isValidPostcode(value)) {
        message.textContent = 'Enter a four-digit postcode'
        return
      }
      container.latest.refine({ postcode: value })
    })

    // One listener for every checkbox in both lists
    container.addEventListener('change', (event) => {
      const checkbox = event.target.closest('input[type="checkbox"]')
      if (!checkbox) return
      const list = checkbox.name // 'cancerTypes' or 'cancerStages'
      const selected = container.latest[list].filter((item) => item.isRefined).map((item) => item.value)
      const next = checkbox.checked ? [...selected, checkbox.value] : selected.filter((value) => value !== checkbox.value)
      container.latest.refine({ [list]: next })
    })

    container.querySelector('.location-and-cancer__clear').addEventListener('click', () => {
      container.latest.refine({ postcode: '', cancerTypes: [], cancerStages: [] })
    })
  }

  // ── Every render ──────────────────────────────────────
  const input = container.querySelector('#postcode')
  if (document.activeElement !== input) input.value = postcode
  container.querySelector('.location-and-cancer__message').textContent = postcode
    ? `Showing services for ${postcode}${postcodeState ? ` (${postcodeState})` : ''}, nearest first`
    : ''

  const byStage = (a, b) => STAGE_ORDER.indexOf(a.value) - STAGE_ORDER.indexOf(b.value)
  container.querySelector('[data-list="cancerTypes"] .location-and-cancer__list').innerHTML = listMarkup('cancerTypes', cancerTypes)
  container.querySelector('[data-list="cancerStages"] .location-and-cancer__list').innerHTML = listMarkup('cancerStages', [...cancerStages].sort(byStage))
  container.querySelector('.location-and-cancer__clear').hidden = !hasSelections
}

export const locationAndCancer = connectLocationAndCancer(render)
