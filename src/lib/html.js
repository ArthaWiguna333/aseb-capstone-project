// Escapes text before it goes into innerHTML, so nothing in a record can inject markup
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

// Where a service is: 'National' or the town and state
export const whereText = (record) => (record.isNational ? 'National' : `${record.addressCity}, ${record.addressState}`)
