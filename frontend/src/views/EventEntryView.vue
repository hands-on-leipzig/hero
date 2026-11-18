<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import axios from 'axios'
import { authenticated, getToken, login, updateToken, userProfile } from '@/auth/keycloak'

const route = useRoute()
const { t } = useI18n()

const slug = computed(() => String(route.params.slug || ''))
const email = ref('')
const code = ref('')
const formToken = ref('')
const step = ref(authenticated.value && userProfile.value?.email ? 'form' : 'choose')
const loading = ref(false)
const error = ref('')
const saved = ref(false)
const people = ref([])
const form = ref(null)
const person = ref({ first_name: '', last_name: '', mobile: '', organization: '' })
const detail = ref({ t_shirt_cut: null, t_shirt_size: null, meal: null })
const photoConsent = ref(null)
const custom = ref({})

const activeEmail = computed(() => (
  authenticated.value && userProfile.value?.email ? userProfile.value.email : email.value.trim()
))

function flowBase() {
  if (import.meta.env.VITE_FLOW_API_URL) return String(import.meta.env.VITE_FLOW_API_URL).replace(/\/$/, '')
  const host = window.location.hostname
  const tier = host.startsWith('dev.') || host === 'localhost' || host === '127.0.0.1'
    ? 'dev.'
    : host.startsWith('test.') ? 'test.' : ''
  return `https://${tier}flow.hands-on-technology.org/api`
}

const flow = axios.create({ baseURL: flowBase() })

async function headers() {
  const value = {}
  if (formToken.value) value['X-Public-Form-Token'] = formToken.value
  if (authenticated.value) {
    try { await updateToken(30) } catch { /* mail-code session */ }
    const token = getToken()
    if (token) value.Authorization = `Bearer ${token}`
  }
  return value
}

function applyForm(payload) {
  form.value = payload
  person.value = {
    first_name: payload?.person?.first_name || '',
    last_name: payload?.person?.last_name || '',
    mobile: payload?.person?.mobile || '',
    organization: payload?.person?.organization || '',
  }
  detail.value = {
    t_shirt_cut: payload?.detail?.t_shirt_cut ?? null,
    t_shirt_size: payload?.detail?.t_shirt_size ?? null,
    meal: payload?.detail?.meal ?? null,
  }
  photoConsent.value = payload?.detail?.photo_consent ?? null
  custom.value = { ...(payload?.custom || {}) }
}

const fields = computed(() => form.value?.fields || [])
const hasShirt = computed(() => fields.value.some((field) => field.editor === 't_shirt'))
const hasMeal = computed(() => fields.value.some((field) => field.editor === 'meal'))
const hasPhoto = computed(() => fields.value.some((field) => field.key === 'photo_consent'))
const photoMessage = computed(() => {
  if (photoConsent.value === true) return t('entry.photoDone')
  if (photoConsent.value === false) return t('entry.photoDenied')
  return t('entry.photoPending')
})
const customFields = computed(() => fields.value.filter((field) => field.kind === 'custom'))

async function loadLookup() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await flow.get(`/public-volunteer-form/${encodeURIComponent(slug.value)}/lookup`, {
      headers: await headers(),
      params: { email: activeEmail.value },
    })
    people.value = data?.people || []
    if (data?.form) {
      applyForm(data.form)
      step.value = 'form'
    } else if (people.value.length > 1) {
      step.value = 'pick'
    } else {
      error.value = t('entry.missing')
      step.value = 'choose'
    }
  } catch (e) {
    error.value = e?.response?.data?.error || t('entry.missing')
  } finally {
    loading.value = false
  }
}

async function sendCode() {
  loading.value = true
  error.value = ''
  try {
    await flow.post(`/public-volunteer-form/${encodeURIComponent(slug.value)}/otp`, {
      email: email.value.trim(),
    }, { headers: await headers() })
    step.value = 'code'
  } catch (e) {
    error.value = e?.response?.data?.error || t('entry.missing')
  } finally {
    loading.value = false
  }
}

async function confirmCode() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await flow.post(`/public-volunteer-form/${encodeURIComponent(slug.value)}/otp/verify`, {
      email: email.value.trim(),
      code: code.value.trim(),
    })
    formToken.value = data?.token || ''
    await loadLookup()
  } catch (e) {
    error.value = e?.response?.data?.error || t('entry.missing')
    loading.value = false
  }
}

async function choosePerson(id) {
  loading.value = true
  error.value = ''
  try {
    const { data } = await flow.get(`/public-volunteer-form/${encodeURIComponent(slug.value)}/person/${id}`, {
      headers: await headers(),
      params: { email: activeEmail.value },
    })
    applyForm(data.form)
    step.value = 'form'
  } catch (e) {
    error.value = e?.response?.data?.error || t('entry.missing')
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!form.value?.person?.id || loading.value) return
  loading.value = true
  error.value = ''
  saved.value = false
  const customPayload = {}
  for (const field of customFields.value) {
    if (field.field_key) customPayload[field.field_key] = custom.value[field.field_key] ?? null
  }
  try {
    await flow.post(`/public-volunteer-form/${encodeURIComponent(slug.value)}/save`, {
      email: activeEmail.value,
      person: { id: form.value.person.id, ...person.value },
      detail: detail.value,
      custom: customPayload,
    }, { headers: await headers() })
    saved.value = true
  } catch (e) {
    error.value = e?.response?.data?.error || t('entry.missing')
  } finally {
    loading.value = false
  }
}

watch(userProfile, (profile) => {
  if (authenticated.value && profile?.email && step.value === 'choose' && !form.value) {
    step.value = 'form'
    loadLookup()
  }
})

if (step.value === 'form') loadLookup()
</script>

<template>
  <div class="hero-entry">
    <h1>{{ t('entry.title') }}</h1>
    <p class="hero-entry-lead">{{ t('entry.lead') }}</p>
    <p v-if="error" class="hero-entry-error">{{ error }}</p>
    <p v-if="loading">{{ t('entry.loading') }}</p>

    <template v-else-if="step === 'choose' || step === 'code'">
      <button type="button" class="glass-btn-accent" @click="login()">{{ t('auth.signInWithSso') }}</button>
      <form v-if="step === 'choose'" class="hero-entry-form" @submit.prevent="sendCode">
        <label>{{ t('entry.email') }}
          <input v-model="email" type="email" required autocomplete="email">
        </label>
        <button type="submit">{{ t('entry.sendCode') }}</button>
      </form>
      <form v-else class="hero-entry-form" @submit.prevent="confirmCode">
        <p>{{ t('entry.codeSent') }}</p>
        <label>{{ t('entry.code') }}
          <input v-model="code" inputmode="numeric" maxlength="6" required autocomplete="one-time-code">
        </label>
        <button type="submit">{{ t('entry.confirm') }}</button>
      </form>
    </template>

    <ul v-else-if="step === 'pick'" class="hero-entry-form">
      <li v-for="item in people" :key="item.id">
        <button type="button" @click="choosePerson(item.id)">{{ item.first_name }} {{ item.last_name }}</button>
      </li>
    </ul>

    <form v-else class="hero-entry-form" @submit.prevent="save">
      <label>{{ t('entry.firstName') }}<input v-model="person.first_name" type="text" required></label>
      <label>{{ t('entry.lastName') }}<input v-model="person.last_name" type="text" required></label>
      <label>{{ t('entry.mobile') }}<input v-model="person.mobile" type="tel"></label>
      <label>{{ t('entry.organization') }}<input v-model="person.organization" type="text"></label>
      <p v-if="hasPhoto">{{ photoMessage }}</p>
      <label v-if="hasShirt">{{ t('entry.shirtCut') }}
        <select v-model="detail.t_shirt_cut">
          <option :value="null">?</option>
          <option value="maenner">{{ t('entry.cutMen') }}</option>
          <option value="frauen">{{ t('entry.cutWomen') }}</option>
        </select>
      </label>
      <label v-if="hasShirt">{{ t('entry.shirtSize') }}
        <select v-model="detail.t_shirt_size">
          <option :value="null">?</option>
          <option v-for="size in ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']" :key="size" :value="size">{{ size }}</option>
        </select>
      </label>
      <label v-if="hasMeal">{{ t('entry.meal') }}
        <select v-model="detail.meal">
          <option :value="null">?</option>
          <option v-for="meal in form.meal_options || []" :key="meal.value" :value="meal.value">{{ meal.label }}</option>
        </select>
      </label>
      <label v-for="field in customFields" :key="field.field_key">
        {{ field.label }}
        <input
          v-if="field.type !== 'select' && field.type !== 'boolean'"
          :type="field.type === 'number' ? 'number' : 'text'"
          :value="custom[field.field_key] ?? ''"
          @input="custom[field.field_key] = $event.target.value || null"
        >
        <select
          v-else-if="field.type === 'select'"
          :value="custom[field.field_key] ?? ''"
          @change="custom[field.field_key] = $event.target.value || null"
        >
          <option value="">?</option>
          <option v-for="option in field.options || []" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
        <span v-else>
          <button type="button" @click="custom[field.field_key] = null">?</button>
          <button type="button" @click="custom[field.field_key] = true">Ja</button>
          <button type="button" @click="custom[field.field_key] = false">Nein</button>
        </span>
      </label>
      <p v-if="saved">{{ t('entry.saved') }}</p>
      <button type="submit">{{ loading ? t('entry.saving') : t('entry.save') }}</button>
    </form>
  </div>
</template>

<style scoped>
.hero-entry {
  max-width: 36rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.hero-entry-lead,
.hero-entry-error {
  margin: 0;
}
.hero-entry-error {
  color: var(--color-danger, #c0392b);
}
.hero-entry-form {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.hero-entry-form label {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-weight: 600;
}
.hero-entry-form input,
.hero-entry-form select {
  font: inherit;
  font-weight: 400;
  padding: 0.55rem 0.7rem;
  border-radius: 8px;
  border: 1px solid var(--color-border, #ccc);
  background: var(--color-bg-elevated, transparent);
  color: inherit;
}
</style>
