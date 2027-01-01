/** When a date is, on this computer: a day alone starts at midnight here. `null` when it is none. */
export const momentOf = (written: string): number | null => {
  const at = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(written) ? `${written}T00:00` : written)
  return Number.isNaN(at) ? null : at
}

/** A link of mine: “Staging https://staging.example.com”, or its address alone. */
export const linkIn = (written: string) => {
  const line = written.trim()
  const from = line.search(/\S+$/)
  const href = line.slice(from)
  return { title: line.slice(0, from).trim() || href, href }
}
