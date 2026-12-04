/**
 * Overlay FLOW volunteer openings onto JOIN/DRAHT venues via draht_id === venue.id.
 *
 * @param {object[]} venues
 * @param {object[]} openings
 */
export function attachVenueNeeds(venues, openings) {
  /** @type {Map<number, object>} */
  const byDraht = new Map()
  for (const opening of openings) {
    for (const id of opening.draht_ids || []) {
      const n = Number(id)
      if (Number.isFinite(n) && n > 0) byDraht.set(n, opening)
    }
  }

  return venues.map((venue) => {
    const drahtId = Number(venue.id)
    const opening = byDraht.get(drahtId)
    if (!opening) {
      return {
        ...venue,
        seeking: false,
        helper_search: null,
        public_url: venue.frontendUrl || null,
        flow_event_id: null,
        partner: venue.partner || null,
        region: venue.region || null,
      }
    }
    const helperSearch = helperSearchForVenue(opening, drahtId)
    return {
      ...venue,
      seeking: !!opening.seeking && hasRoles(helperSearch),
      helper_search: helperSearch,
      public_url: opening.public_url || venue.frontendUrl || null,
      flow_event_id: opening.id ?? null,
      partner: opening.partner || venue.partner || null,
      region: opening.region || venue.region || null,
    }
  })
}

/**
 * Explore and Challenge can share one FLOW event, so its helper search lists the roles of
 * both programs. A venue is one program only: keep the cross and local scopes and the scope
 * of the venue's own program, drop the other program's.
 *
 * @param {object} opening
 * @param {number} drahtId
 * @returns {object|null}
 */
function helperSearchForVenue(opening, drahtId) {
  const helperSearch = opening.helper_search ?? null
  const scopes = helperSearch?.scopes
  if (!Array.isArray(scopes)) return helperSearch

  const entry = (opening.draht_programs || []).find((p) => Number(p?.draht_id) === drahtId)
  const programId = Number(entry?.program_id)
  // Older FLOW without draht_programs, or no program stored: nothing to filter by.
  if (!Number.isFinite(programId) || programId <= 0) return helperSearch

  return {
    ...helperSearch,
    scopes: scopes.filter((scope) => scope?.program_id == null || Number(scope.program_id) === programId),
  }
}

/**
 * @param {object|null} helperSearch
 * @returns {boolean}
 */
function hasRoles(helperSearch) {
  return (helperSearch?.scopes || []).some((scope) => (scope?.roles || []).length > 0)
}

/**
 * @param {object} venue
 * @returns {string[]}
 */
export function venueOpenRoles(venue) {
  const scopes = venue?.helper_search?.scopes
  if (!Array.isArray(scopes)) return []
  const out = []
  for (const scope of scopes) {
    for (const role of scope.roles || []) {
      if (role && !out.includes(role)) out.push(role)
    }
  }
  return out
}
