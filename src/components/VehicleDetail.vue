<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import DeadlineBadge from './DeadlineBadge.vue'
import SectionNav from './SectionNav.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import QRCode from 'qrcode'
import Modal from './Modal.vue'
import { auditEntry } from '../audit'
import { all, get, post, url, upload, message } from '../api'
import { t, vehicleLabel, stamp, date, statusText, orderNumber } from '../format'
import type { Vehicle, Order, Defect, Deadline, Attachment, Audit, Mileage } from '../types'
const props = withDefaults(defineProps<{ vehicle: Vehicle; active?: boolean; initialTab?: 'overview' | 'deadlines' }>(), { active: true, initialTab: 'overview' })
const emit = defineEmits<{
  close: []
  edit: [Vehicle]
  order: [Order]
  create: []
  defect: [Defect]
  deadline: []
  changed: []
}>()
const v = ref(props.vehicle),
  tab = ref<string>(props.initialTab),
  orders = ref<Order[]>([]),
  defects = ref<Defect[]>([]),
  deadlines = ref<Deadline[]>([]),
  attachments = ref<Attachment[]>([]),
  audit = ref<Audit[]>([]),
  mileage = ref<Mileage[]>([])
const km = ref<number | null>(props.vehicle.mileage),
  kmDate = ref(new Date().toLocaleDateString('sv-SE')),
  qr = ref(''),
  link = ref(''),
  linkActive = ref<boolean | null>(null),
  driverAvailable = ref(true),
  busy = ref(false),
  error = ref(''),
  notice = ref('')
async function load() {
  ;[orders.value, defects.value, deadlines.value, attachments.value, audit.value, mileage.value] =
    await Promise.all([
      all('orders', { vehicle_id: v.value.id }),
      all('defects', { vehicle_id: v.value.id }),
      all('deadlines', { vehicle_id: v.value.id }),
      all('attachments', { vehicle_id: v.value.id }),
      all('audit', { vehicle_id: v.value.id }),
      all('mileage', { vehicle_id: v.value.id }),
    ])
}
onMounted(async () => {
  try {
    await load()
  } catch (e) {
    error.value = message(e)
  }
})
watch(
  () => props.active,
  async (active) => {
    if (!active) return
    error.value = ''
    try {
      const rows = await all('vehicles', { id: v.value.id })
      if (rows[0]) v.value = rows[0]
      await load()
    } catch (e) {
      error.value = message(e)
    }
  },
)
const history = computed(() =>
  audit.value.map((entry) => ({ ...entry, presentation: auditEntry(entry) })),
)
async function saveKm() {
  busy.value = true
  try {
    v.value = await post('/api/v1/actions/mileage', {
      data: { vehicle_id: v.value.id, value: km.value, date: kmDate.value },
    })
    await load()
    emit('changed')
    notice.value = t('Kilometerstand bestätigt.')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
async function showLink(token?: string | null) {
  link.value = token ? location.origin + url('/fahrer') + '#' + token : ''
  qr.value = link.value ? await QRCode.toDataURL(link.value, { width: 360, margin: 2 }) : ''
}
watch(() => [tab.value, props.active, v.value.id, v.value.version], async (_, __, cleanup) => {
  if (tab.value !== 'driver' || props.active === false) return
  let current = true
  cleanup(() => { current = false })
  linkActive.value = null; link.value = ''; qr.value = ''; error.value = ''
  driverAvailable.value = !v.value.archived
  if (v.value.archived) return
  try {
    const state = await get<{ available?: boolean; active: boolean; token: string | null }>(`/api/v1/vehicles/${v.value.id}/driver-link`)
    if (!current) return
    driverAvailable.value = state.available !== false
    linkActive.value = state.active
    await showLink(state.token)
  } catch (e) { if (current) error.value = message(e) }
}, { immediate: true })
async function createLink(revoke = false) {
  if (linkActive.value && !window.confirm(revoke ? t('Den Fahrerzugang wirklich widerrufen?') : t('Der bisherige Fahrer-QR-Code wird ungültig. Neuen Code erzeugen?'))) return
  busy.value = true
  try {
    const r = await post<{ token?: string }>('/api/v1/actions/vehicle-link', {
      data: { vehicle_id: v.value.id, revoke },
    })
    linkActive.value = !revoke
    await showLink(r.token)
    notice.value = revoke
      ? t('Fahrerlinks widerrufen.')
      : t('Neuer Link erstellt. Bisherige QR-Codes sind jetzt ungültig.')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
async function complete(d: Deadline) {
  busy.value = true
  try {
    await post('/api/v1/actions/deadline-complete', {
      data: { id: d.id, date: kmDate.value, km: km.value },
    })
    await load()
    emit('changed')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
async function addFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  busy.value = true
  try {
    await upload('/api/v1/attachments', file, { vehicle_id: v.value.id })
    await load()
    emit('changed')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
async function download(a: Attachment) {
  try {
    const axios = (await import('@nextcloud/axios')).default
    const r = await axios.get(url(`/api/v1/attachments/${a.id}`), { responseType: 'blob' })
    const href = URL.createObjectURL(r.data)
    const anchor = document.createElement('a')
    anchor.href = href
    anchor.download = a.name
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  } catch (e) {
    error.value = message(e)
  }
}
const print = () => window.print()
const tabs = [
  ['overview', t('Fahrzeugdaten')],
  ['history', t('Historie')],
  ['orders', t('Aufträge')],
  ['defects', t('Mängel')],
  ['deadlines', t('Termine')],
  ['files', t('Dokumente')],
  ['driver', t('Fahrer-QR')],
]
</script>
<template>
  <Modal :section-key="tab" :title="vehicleLabel(v)" :active="active" @close="!busy && emit('close')">
    <template #navigation>
      <div class="wm-actions wm-no-print wm-vehicle-actions">
        <NcButton variant="primary" :disabled="v.archived" @click="emit('create')">
{{
          t('Werkstatttermin anlegen')
        }}
</NcButton>
        <NcButton @click="emit('edit', v)">{{ t('Stammdaten bearbeiten') }}</NcButton>
      </div>
      <SectionNav v-model="tab" :options="tabs" :label="t('Fahrzeugakte')" />
    </template>
    <div class="wm-form">
      <section v-if="tab === 'overview'">
        <p class="wm-guide wm-no-print">
          {{
            t(
              'Hier gehört alles zu diesem Fahrzeug zusammen. „Werkstatttermin anlegen“ übernimmt das Fahrzeug automatisch. Über die Leiste oben wechseln Sie jederzeit zwischen Fahrzeugdaten, Historie, Aufträgen und weiteren Bereichen.',
            )
          }}
        </p>
        <div class="wm-three">
          <div>
            <small>{{ t('FIN') }}</small><strong>{{ v.vin || '–' }}</strong>
          </div>
          <div>
            <small>{{ t('Erstzulassung') }}</small><strong>{{ date(v.registration) }}</strong>
          </div>
          <div>
            <small>{{ t('Kilometerstand') }}</small><strong>{{ v.mileage ?? '–' }} km</strong><small>{{ date(v.mileage_date) }}</small>
          </div>
        </div>
        <p class="wm-preserve">{{ v.notes }}</p>
      </section>
        <fieldset v-if="tab === 'overview' || tab === 'deadlines'" class="wm-no-print">
          <legend>{{ t('Kilometerstand bestätigen / Erledigungsdaten') }}</legend>
          <div class="wm-two">
            <label>{{ t('Kilometer') }}<input v-model.number="km" type="number" min="0" /></label><label>{{ t('Datum') }}<input v-model="kmDate" type="date" /></label>
          </div>
          <NcButton :disabled="busy || km === null" @click="saveKm">
            {{ t('Kilometerstand bestätigen') }}
          </NcButton>
        </fieldset>
      <section v-if="tab === 'orders'">
        <article v-for="o in orders" :key="o.id" class="wm-log">
          <NcButton @click="emit('order', o)">{{ orderNumber(o.id) }} · {{ o.title }}</NcButton><span class="wm-badge" :data-status="o.status">{{ statusText(o.status) }}</span>
        </article>
        <p v-if="!orders.length">{{ t('Noch keine Aufträge.') }}</p>
      </section>
      <section v-if="tab === 'defects'">
        <article v-for="d in defects" :key="d.id" class="wm-log">
          <p>{{ d.description }}</p>
          <span class="wm-badge" :data-status="d.status">{{ statusText(d.status) }}</span><NcButton @click="emit('defect', d)">{{ t('Prüfen / bearbeiten') }}</NcButton>
        </article>
        <p v-if="!defects.length">{{ t('Keine Mängelmeldungen.') }}</p>
      </section>
      <section v-if="tab === 'deadlines'">
        <NcButton @click="emit('deadline')">{{ t('Termin / Frist hinzufügen') }}</NcButton>
        <article v-for="d in deadlines" :key="d.id" class="wm-log">
          <strong>{{ d.title }}</strong>
          <p>
            {{ date(d.due_date) }} <span v-if="d.due_km !== null"> · {{ d.due_km }} km</span>
          </p>
          <DeadlineBadge :deadline="d" :vehicle="v" /><NcButton v-if="d.status === 'open'" :disabled="busy" @click="complete(d)">
            {{ t('Mit obigen Erledigungsdaten abschließen') }}
          </NcButton>
        </article>
      </section>
      <section v-if="tab === 'files'">
        <label>{{ t('Foto / PDF hinzufügen (max. 8 MB)')
          }}<input
            type="file"
            :disabled="busy"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            @change="addFile"
        /></label>
        <div class="wm-chips">
          <NcButton
            v-for="a in attachments.filter((a) => a.ready)"
            :key="a.id"
            @click="download(a)"
          >
            {{ a.name }}
          </NcButton>
        </div>
      </section>
      <section v-if="tab === 'driver'" class="wm-qr">
        <template v-if="driverAvailable && !v.archived">
          <p class="wm-no-print">
            {{
              t(
                'Ein neuer QR-Code ersetzt alle bisherigen Fahrerlinks dieses Fahrzeugs. Der Link erlaubt Meldungen und zeigt freigegebene offene Mängel.',
              )
            }}
          </p>
          <p v-if="linkActive === false" role="status">{{ t('Für dieses Fahrzeug ist kein Fahrer-QR-Code aktiv.') }}</p>
          <p v-else-if="linkActive && !qr" role="status">{{ t('Ein älterer Fahrer-QR-Code ist aktiv. Er kann nicht erneut angezeigt werden. Für den erneuten Druck einen neuen Code erzeugen; der alte wird dabei ungültig.') }}</p>
          <p v-else-if="linkActive && qr" role="status">{{ t('Ein Fahrer-QR-Code ist aktiv und kann erneut gedruckt werden.') }}</p>
          <div class="wm-actions wm-no-print">
            <NcButton :disabled="busy || linkActive === null" variant="primary" @click="createLink()">
              {{ t('Neuen Fahrzeug-QR-Code erzeugen') }}
</NcButton><NcButton :disabled="busy" @click="createLink(true)">
              {{ t('Alle Fahrerlinks widerrufen') }}
            </NcButton>
          </div>
          <template v-if="qr">
            <h3>{{ t('Mangel melden') }} · {{ v.plate || v.number }}</h3>
            <img :src="qr" :alt="t('QR-Code zur Mängelmeldung')" />
            <p>{{ t('Scannen, Mangel beschreiben, absenden.') }}</p>
            <label class="wm-no-print">{{ t('Fahrzeuglink – sicher weitergeben')
              }}<input
                :value="link"
                readonly
                @focus="($event.target as HTMLInputElement).select()"
/></label><NcButton class="wm-no-print" @click="print">
              {{ t('QR-Code drucken') }}
            </NcButton>
          </template>
        </template>
        <p v-else>{{ t('Für dieses Fahrzeug ist der Fahrerzugang ausgeschaltet. Die Freigabe lässt sich in den Fahrzeugstammdaten prüfen.') }}</p>
      </section>
      <section v-if="tab === 'history'">
        <h3>{{ t('Kilometerhistorie') }}</h3>
        <p v-if="!mileage.length">{{ t('Noch keine Kilometerstände bestätigt.') }}</p>
        <p v-for="m in mileage" :key="m.id">{{ date(m.date) }} · {{ m.value }} km</p>
        <h3>{{ t('Änderungsprotokoll') }}</h3>
        <p v-if="!history.length">{{ t('Noch keine Änderungen protokolliert.') }}</p>
        <article v-for="a in history" :key="a.id" class="wm-log">
          <strong>{{ a.presentation.title }}</strong>
          <p class="wm-muted">{{ stamp(a.created_at) }} · {{ a.presentation.actor }}</p>
          <dl class="wm-history-details">
            <template v-for="line in a.presentation.lines" :key="line.label">
              <dt>{{ line.label }}</dt>
              <dd class="wm-preserve">{{ line.value }}</dd>
            </template>
          </dl>
        </article>
      </section>
      <p v-if="error" role="alert" class="wm-error">{{ error }}</p>
      <p v-if="notice" role="status">{{ notice }}</p>
    </div>
  </Modal>
</template>
