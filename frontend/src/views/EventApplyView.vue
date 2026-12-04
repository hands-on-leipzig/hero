<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { fetchVolunteerOpenings } from '@/services/api'
import { venueOpenRoles } from '@/utils/attachVenueNeeds'
import { venueEventRoute } from '@/utils/venueEventRoute'
import VolunteerInquiryModal from '@/components/VolunteerInquiryModal.vue'

/**
 * Landing page for "Für diese Rolle melden" on the FLOW public event page:
 * /mithelfen/:slug?rolle=… opens the inquiry for that role right away.
 */

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()

const loading = ref(true)
const error = ref('')
const opening = ref(null)
const activeRole = ref('')
const roleGone = ref('')

const slug = computed(() => String(route.params.slug || '').trim().toLowerCase())
const requestedRole = computed(() => {
  const raw = route.query.rolle ?? route.query.role
  return String(Array.isArray(raw) ? raw[0] : raw || '').trim()
})

/** Shape VolunteerInquiryModal expects (it was built for venues). */
const venue = computed(() => {
  const o = opening.value
  if (!o) return null
  return { id: o.id, flow_event_id: o.id, name: o.name, partner: o.partner, public_url: o.public_url }
})

const roles = computed(() => (opening.value?.seeking ? venueOpenRoles(opening.value) : []))

const dateLabel = computed(() => {
  const o = opening.value
  if (!o?.date) return t('events.dateTbd')
  const start = new Date(`${o.date}T00:00:00`)
  if (Number.isNaN(start.getTime())) return t('events.dateTbd')
  const fmt = new Intl.DateTimeFormat(locale.value === 'en' ? 'en-GB' : 'de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const days = Math.max(Number(o.days || 1), 1)
  if (days > 1) {
    const end = new Date(start)
    end.setDate(end.getDate() + days - 1)
    return `${fmt.format(start)}–${fmt.format(end)}`
  }
  return fmt.format(start)
})

const placeLine = computed(() => [opening.value?.partner, opening.value?.region].filter(Boolean).join(' · '))

const eventHref = computed(() => {
  const target = venue.value ? venueEventRoute(venue.value) : null
  return target ? router.resolve(target).href : ''
})

function openRole(role) {
  roleGone.value = ''
  activeRole.value = role
}

function closeInquiry() {
  activeRole.value = ''
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await fetchVolunteerOpenings()
    opening.value = data.find((o) => String(o.slug || '').toLowerCase() === slug.value) || null
    const wanted = requestedRole.value
    if (opening.value && wanted) {
      const match = roles.value.find((role) => role.localeCompare(wanted, 'de', { sensitivity: 'accent' }) === 0)
      if (match) activeRole.value = match
      else roleGone.value = wanted
    }
  } catch {
    error.value = t('apply.loadError')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="hero-page liquid-surface-scope">
    <main class="apply-main">
      <p v-if="loading" class="apply-status liquid-surface">
        <i class="bi bi-arrow-repeat spin" aria-hidden="true" />
        {{ t('apply.loading') }}
      </p>

      <p v-else-if="error" class="apply-status apply-status--error liquid-surface">
        <i class="bi bi-exclamation-circle" aria-hidden="true" />
        {{ error }}
        <button type="button" class="btn btn-secondary btn-sm" @click="load">{{ t('events.retry') }}</button>
      </p>

      <section v-else-if="!opening" class="apply-card liquid-surface">
        <h1 class="apply-title">{{ t('apply.notFoundTitle') }}</h1>
        <p class="apply-muted">{{ t('apply.notFound') }}</p>
        <RouterLink class="glass-btn-accent apply-cta" :to="{ name: 'events' }">{{ t('events.moreEvents') }}</RouterLink>
      </section>

      <section v-else class="apply-card liquid-surface liquid-surface--accent">
        <p class="apply-kicker">{{ t('apply.kicker') }}</p>
        <h1 class="apply-title">{{ opening.name }}</h1>
        <p class="apply-meta">
          <span><i class="bi bi-calendar3" aria-hidden="true" /> {{ dateLabel }}</span>
          <span v-if="placeLine"><i class="bi bi-geo-alt" aria-hidden="true" /> {{ placeLine }}</span>
        </p>

        <p v-if="roleGone" class="apply-hint" role="status">
          <i class="bi bi-info-circle" aria-hidden="true" />
          {{ t('apply.roleGone', { role: roleGone }) }}
        </p>

        <template v-if="roles.length">
          <h2 class="apply-label">{{ t('apply.pickRole') }}</h2>
          <div class="apply-chips">
            <button
              v-for="role in roles"
              :key="role"
              type="button"
              class="role-chip role-chip--action"
              :title="t('events.inquireRole', { role })"
              @click="openRole(role)"
            >
              {{ role }}
            </button>
          </div>
        </template>
        <p v-else class="apply-muted">{{ t('apply.noOpenRoles') }}</p>

        <div class="apply-links">
          <RouterLink v-if="eventHref" :to="eventHref">{{ t('events.viewEvent') }}</RouterLink>
          <RouterLink :to="{ name: 'events' }">{{ t('events.moreEvents') }}</RouterLink>
        </div>
      </section>

      <VolunteerInquiryModal
        :key="`${opening?.id || ''}-${activeRole}`"
        :venue="activeRole ? venue : null"
        :role="activeRole"
        @close="closeInquiry"
      />
    </main>
  </div>
</template>

<style scoped>
.apply-main {
  max-width: 48rem;
  margin: 0 auto;
  padding: 1.5rem 1.25rem 3rem;
}

.apply-card {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 1.5rem 1.35rem;
}

.apply-kicker,
.apply-label {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-text-subtle);
}

.apply-title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--color-text);
}

.apply-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 1rem;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.apply-meta .bi {
  margin-right: 0.3rem;
}

.apply-label {
  margin-top: 0.5rem;
}

.apply-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.apply-hint,
.apply-muted {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.apply-hint .bi {
  margin-right: 0.3rem;
}

.apply-links {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 0.5rem;
  font-size: var(--text-sm);
}

.apply-cta {
  align-self: flex-start;
}

.apply-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem 1.25rem;
}

.apply-status--error {
  color: var(--color-danger, #b42318);
}
</style>
