<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import QRCode from 'qrcode'
import SectionNav from './SectionNav.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import Modal from './Modal.vue'
import EmployeePlan from './EmployeePlan.vue'
import AppointmentEditor from './AppointmentEditor.vue'
import { useDirtySnapshot, confirmDiscard } from '../dirty'
import { pickupPrintHtml } from '../pickup-print'
import { all, command, get, post, upload, message } from '../api'
import {
  t,
  vehicleLabel,
  orderNumber,
  duration,
  total,
  stamp,
  statusText,
  localInput,
  iso,
} from '../format'
import type {
  Order,
  Vehicle,
  Employee,
  Active,
  Interval,
  Part,
  Defect,
  Attachment,
  Snippet,
  PickupPassAdmin,
  Appointment,
} from '../types'
const printReport = () => window.print()
const props = defineProps<{
  initialSection?: 'work' | 'parts'
  closeLabel?: string
  order: Order
  vehicle?: Vehicle
  master: boolean
  employees: Employee[]
}>()
const emit = defineEmits<{ close: []; changed: [] }>()
const current = ref(props.order),
  intervals = ref<Interval[]>([]),
  parts = ref<Part[]>([]),
  defects = ref<Defect[]>([]),
  attachments = ref<Attachment[]>([]),
  snippets = ref<Snippet[]>([]),
  active = ref<Active[]>([])
const employee = ref(''),
  note = ref(''),
  selectedSteps = ref<string[]>([]),
  reason = ref('Pause'),
  resolved = ref<string[]>([]),
  busy = ref(false),
  error = ref(''),
  notice = ref('')
const overrideReason = ref('')
const plannedEmployee = ref(props.order.planned_employee_id ?? '')
const loaner = ref(props.order.loaner_requested ?? false)
const scheduleStart = ref(localInput(props.order.planned_start ?? null)), scheduleEnd = ref(localInput(props.order.due_at ?? null)), scheduleMinutes = ref<number | null>(props.order.minutes ?? null), scheduleReason = ref('')
const linkedAppointment = ref<Appointment | null>(null), editingAppointment = ref(false)
const pickup = ref<PickupPassAdmin | null>(null)
const pickupQr = ref('')
const partForm = ref(false),
  partTitle = ref(''),
  quantity = ref(1),
  partNumber = ref(''),
  partNote = ref(''),
  partPriority = ref('normal'),
  partFile = ref<File | null>(null)
const correcting = ref<Interval | null>(null),
  correctionStart = ref(''),
  correctionEnd = ref(''),
  correctionReason = ref(''),
  changeReason = ref('')
const { dirty, reset: resetDraft } = useDirtySnapshot(() => ({ note: note.value, steps: selectedSteps.value, reason: reason.value, resolved: resolved.value, override: overrideReason.value, part: partForm.value ? [partTitle.value, quantity.value, partNumber.value, partNote.value, partPriority.value, partFile.value?.name] : null, correction: correcting.value ? [correctionStart.value, correctionEnd.value, correctionReason.value] : null, changeReason: changeReason.value }))
const planDirty = computed(() => loaner.value !== (current.value.loaner_requested ?? false) || plannedEmployee.value !== (current.value.planned_employee_id ?? '') || scheduleStart.value !== localInput(current.value.planned_start ?? null) || scheduleEnd.value !== localInput(current.value.due_at ?? null) || scheduleMinutes.value !== (current.value.minutes ?? null) || !!scheduleReason.value)
function close() { if (!busy.value && confirmDiscard(dirty.value || planDirty.value)) emit('close') }
const running = computed(() => active.value.find((a) => a.order_id === current.value.id))
const elapsed = computed(() => total(intervals.value))
const employeeName = (id: string) =>
  props.employees.find((e) => e.id === id)?.name ?? t('Mitarbeiter')
async function load() {
  const id = current.value.id
  const values = await Promise.all([
    all('intervals', { order_id: id }),
    all('parts', { order_id: id }),
    all('attachments', { order_id: id }),
    all('active'),
    all('snippets'),
    props.master ? all('defects', { order_id: id }) : Promise.resolve([]),
  ])
  ;[intervals.value, parts.value, attachments.value, active.value, snippets.value, defects.value] =
    values
  if (props.master) {
    await loadPickup()
    const result = await get<{ appointment: Appointment | null }>(`/api/v1/orders/${id}/appointment`)
    linkedAppointment.value = result?.appointment ?? null
  }
}
async function loadPickup() {
  pickup.value = await get<PickupPassAdmin>(`/api/v1/orders/${current.value.id}/pickup`)
  pickupQr.value = pickup.value.url ? await QRCode.toDataURL(pickup.value.url, { width: 360, margin: 2, errorCorrectionLevel: 'M' }) : ''
}
async function pickupAction(operation: 'send' | 'ready' | 'collected' | 'rotate' | 'revoke') {
  if (!pickup.value || busy.value) return
  if (['rotate', 'revoke', 'collected'].includes(operation) && !window.confirm(t('Diese Aktion macht den bisherigen Abholcode ungültig. Fortfahren?'))) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await command(`/api/v1/orders/${current.value.id}/pickup/${operation}`, { version: pickup.value.version })
    await loadPickup()
    notice.value = ({ send: t('Abholcode ist für den E-Mail-Versand vorgemerkt.'), ready: t('Fahrzeug ist abholbereit. Bei hinterlegter Kunden-E-Mail wird der Abholcode gesendet.'), collected: t('Fahrzeug als abgeholt markiert; der Code ist ungültig.'), rotate: t('Neuer Abholcode erstellt; der bisherige Code ist ungültig.'), revoke: t('Abholcode widerrufen.') } as Record<string, string>)[operation]
    emit('changed')
  } catch (e) { error.value = message(e) } finally { busy.value = false }
}
async function printPickup() {
  if (!pickup.value?.url || !pickupQr.value) return
  const win = window.open('', '_blank')
  if (!win) { error.value = t('Druckfenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.'); return }
  win.opener = null
  busy.value = true
  error.value = ''
  try {
    await loadPickup()
    if (!pickup.value?.url || !pickupQr.value) throw new Error(t('Der Abholcode ist nicht mehr aktiv.'))
    win.document.open()
    win.document.write(pickupPrintHtml(pickup.value.print_title, pickup.value.print_body, pickupQr.value, t('QR-Code für die Fahrzeugabholung')))
    win.addEventListener('load', () => { win.focus(); win.print() }, { once: true })
    win.document.close()
  } catch (e) { win.close(); error.value = message(e) } finally { busy.value = false }
}
onMounted(async () => {
  try {
    await load()
  } catch (e) {
    error.value = message(e)
  }
})
async function act(action: string) {
  if (busy.value) return
  notice.value = ''
  busy.value = true
  error.value = ''
  try {
    current.value = await command<Order>(`/api/v1/orders/${current.value.id}/${action}`, {
      version: current.value.version,
      employee_id: employee.value,
      note: note.value,
      steps: selectedSteps.value,
      reason: ['rework', 'cancel'].includes(action) ? changeReason.value : reason.value,
      resolved_defects: resolved.value,
      override_reason: overrideReason.value,
    })
    employee.value = ''
    note.value = ''
    selectedSteps.value = []
    resetDraft()
    emit('changed')
    notice.value =
      (
        {
          start: t('Arbeit gestartet. Die Zeit läuft – Sie können jetzt zum Fahrzeug gehen.'),
          pause: t('Auftrag pausiert. Die Arbeitszeit ist gespeichert und läuft nicht weiter.'),
          finish: t(
            'Fertigmeldung gespeichert. Die Zeit ist gestoppt; der Meister prüft den Auftrag.',
          ),
          approve: t('Auftrag geprüft und abgeschlossen.'),
          release: t('Auftrag freigegeben und am Werkstatt-Tablet sichtbar.'),
          rework: t('Auftrag zur Nacharbeit wieder geöffnet.'),
          cancel: t('Auftrag storniert. Die bisherigen Einträge bleiben erhalten.'),
        } as Record<string, string>
      )[action] ?? t('Änderung gespeichert.')
    if (props.master || current.value.status !== 'completed') await load()
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
async function savePlan() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    current.value = await command<Order>(`/api/v1/orders/${current.value.id}/plan`, {
      version: current.value.version,
      planned_employee_id: plannedEmployee.value || null,
    })
    notice.value = plannedEmployee.value ? t('Vorplanung gespeichert. Kollegen dürfen den Auftrag weiterhin übernehmen.') : t('Vorplanung aufgehoben.')
    emit('changed')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
async function saveSchedule() {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    current.value = await command<Order>(`/api/v1/orders/${current.value.id}/reschedule`, {
      version: current.value.version, loaner_requested: loaner.value, minutes: scheduleMinutes.value || null, planned_start: iso(scheduleStart.value), due_at: iso(scheduleEnd.value), override_reason: scheduleReason.value,
    })
    loaner.value = current.value.loaner_requested ?? false
    scheduleStart.value = localInput(current.value.planned_start ?? null); scheduleEnd.value = localInput(current.value.due_at ?? null); scheduleReason.value = ''
    notice.value = t('Auftragsplanung gespeichert.'); emit('changed')
  } catch (e) { error.value = message(e) } finally { busy.value = false }
}
async function appointmentSaved(appointment: Appointment) {
  editingAppointment.value = false
  linkedAppointment.value = appointment.status === 'confirmed' ? appointment : null
  try {
    const updated = await all('orders', { id: current.value.id })
    if (updated[0]) current.value = updated[0]
    loaner.value = current.value.loaner_requested ?? false
    scheduleStart.value = localInput(current.value.planned_start ?? null); scheduleEnd.value = localInput(current.value.due_at ?? null)
    scheduleMinutes.value = current.value.minutes ?? null
    notice.value = t('Werkstatttermin gespeichert.'); emit('changed')
  } catch (e) { error.value = message(e) }
}
async function requestPart(pause: boolean) {
  if (busy.value) return
  notice.value = ''
  busy.value = true
  error.value = ''
  try {
    const p = await command<Part>('/api/v1/actions/part-request', {
      order_id: current.value.id,
      employee_id: employee.value,
      title: partTitle.value,
      quantity: quantity.value,
      part_number: partNumber.value,
      priority: partPriority.value,
      note: partNote.value,
      pause,
    })
    notice.value = pause
      ? t('Teileanforderung gespeichert. Der Auftrag ist pausiert; die Zeit läuft nicht weiter.')
      : t('Teileanforderung gespeichert. Die Arbeitszeit läuft weiter.')
    if (partFile.value) {
      try {
        await upload('/api/v1/attachments', partFile.value, {
          order_id: current.value.id,
          part_id: p.id,
        })
      } catch (e) {
        notice.value += ' ' + t('Foto fehlgeschlagen: ') + message(e)
      }
    }
    partForm.value = false
    resetDraft()
    employee.value = ''
    await refreshOrder()
    emit('changed')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
async function refreshOrder() {
  const preservePlan = planDirty.value
  const rows = await all('orders', { vehicle_id: current.value.vehicle_id })
  const updated = rows.find((x) => x.id === current.value.id)
  if (updated) {
    current.value = updated
    if (!preservePlan) plannedEmployee.value = updated.planned_employee_id ?? ''
  }
  await load()
}
async function partStatus(p: Part, status: string) {
  busy.value = true
  try {
    await post('/api/v1/actions/part-status', { data: { id: p.id, version: p.version, status } })
    await refreshOrder()
    emit('changed')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
function correct(i: Interval) {
  correcting.value = i
  correctionStart.value = localInput(i.started)
  correctionEnd.value = localInput(i.ended)
  correctionReason.value = ''
}
async function saveCorrection() {
  if (!correcting.value) return
  busy.value = true
  try {
    await post('/api/v1/actions/time-correct', {
      data: {
        id: correcting.value.id,
        version: correcting.value.version,
        started: Math.floor(new Date(correctionStart.value).getTime() / 1000),
        ended: Math.floor(new Date(correctionEnd.value).getTime() / 1000),
        reason: correctionReason.value,
      },
    })
    correcting.value = null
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
    const { url } = await import('../api')
    const r = await axios.get(url(`/api/v1/attachments/${a.id}`), { responseType: 'blob' })
    const href = URL.createObjectURL(r.data)
    const link = document.createElement('a')
    link.href = href
    link.download = a.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  } catch (e) {
    error.value = message(e)
  }
}
async function addFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  busy.value = true
  try {
    await upload('/api/v1/attachments', file, { order_id: current.value.id })
    await refreshOrder()
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
function setPartFile(event: Event) {
  partFile.value = (event.target as HTMLInputElement).files?.[0] ?? null
}
async function reload() {
  busy.value = true
  try {
    await refreshOrder()
    error.value = ''
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
const section = ref<string>(props.initialSection ?? 'work')
const sections = computed(() => [
  ['work', t('Auftrag')], ['log', t('Arbeitsprotokoll')], ['parts', t('Teile')],
  ['files', t('Anhänge')], ...(props.master && pickup.value ? [['pickup', t('Abholung')]] : []),
])
</script>
<template>
  <Modal :section-key="section" :dirty="dirty || planDirty" :locked="busy" :close-label="closeLabel" :title="orderNumber(current.id) + ' · ' + current.title" @close="!busy && emit('close')">
    <p v-if="current.loaner_requested" class="wm-guide"><strong>{{ t('Kunde wünscht einen Ersatzwagen') }}</strong></p>
    <template #navigation>
      <SectionNav v-model="section" :options="sections" :label="t('Auftragsdetails')" />
    </template>
    <div class="wm-form wm-printable">
      <label v-if="master && (error.includes('kapazität') || overrideReason)">{{ t('Begründung für Überbuchung') }}<input v-model="overrideReason" maxlength="2000" /></label>
      <p v-if="error" role="alert" class="wm-error">{{ error }}</p>
      <p v-if="notice" role="status" class="wm-success wm-no-print">{{ notice }}</p>
      <div v-if="section === 'work' && current.status === 'review'" class="wm-guide wm-no-print">
        <strong>{{ t('Die Arbeit ist fertig gemeldet') }}</strong>
        <p>
          {{
            master
              ? t(
                  'Prüfen Sie das Arbeitsprotokoll und die Teileanforderungen. Bestätigen Sie unten, welche Mängel behoben sind, und schließen Sie den Auftrag ab.',
                )
              : t(
                  'Der Meister prüft den Auftrag. Ihre Arbeitszeit ist bereits gestoppt. Sie können einen anderen offenen Auftrag auswählen.',
                )
          }}
        </p>
      </div>
      <div class="wm-detail-heading">
        <strong>{{ vehicleLabel(vehicle) }}</strong><span class="wm-badge" :data-status="current.status">{{
          statusText(current.status)
        }}</span>
        <span v-if="current.priority === 'urgent'" class="wm-badge" data-status="urgent">{{ t('Dringend') }}</span>
      </div>
      <p class="wm-preserve">{{ current.description }}</p>
      <EmployeePlan :order="current" :employees="employees" />
      <fieldset v-if="master && pickup && section === 'pickup'" class="wm-no-print">
        <legend>{{ t('Abholcode') }}</legend>
        <p class="wm-muted">{{ t('Der QR-Code ist ein übertragbarer Abholschein. Senden oder drucken Sie ihn nur für die abholende Person. Er zeigt keine Auftrags-, Preis- oder Kontaktdaten.') }}</p>
        <div class="wm-pickup-admin">
          <img v-if="pickupQr" :src="pickupQr" :alt="t('QR-Code für die Fahrzeugabholung')" />
          <div>
            <p><strong>{{ pickup.customer_name }}</strong><br />{{ vehicleLabel(vehicle) }}</p>
            <p v-if="pickup.collected">{{ t('Abgeholt – Code ungültig') }}</p>
            <p v-else-if="pickup.revoked">{{ t('Widerrufen – Code ungültig') }}</p>
            <p v-else-if="pickup.ready">{{ t('Abholbereit') }}</p>
            <p v-else>{{ t('Noch nicht abholbereit') }}</p>
            <p v-if="pickup.recipient" class="wm-muted">{{ t('E-Mail an') }}: {{ pickup.recipient }}</p>
          </div>
        </div>
        <div class="wm-actions">
          <NcButton :disabled="busy || !pickup.url || !pickup.recipient" @click="pickupAction('send')">{{ t('Per E-Mail senden') }}</NcButton>
          <NcButton :disabled="busy || !pickup.url" @click="printPickup">{{ t('Abholschein drucken') }}</NcButton>
          <NcButton v-if="pickup.url && !pickup.ready" variant="primary" :disabled="busy" @click="pickupAction('ready')">{{ t('Fahrzeug abholbereit') }}</NcButton>
          <NcButton v-if="pickup.url" :disabled="busy" @click="pickupAction('collected')">{{ t('Als abgeholt markieren') }}</NcButton>
          <NcButton v-if="!pickup.collected" :disabled="busy" @click="pickupAction('rotate')">{{ t('Neuen Code erstellen') }}</NcButton>
          <NcButton v-if="pickup.url" :disabled="busy" @click="pickupAction('revoke')">{{ t('Code widerrufen') }}</NcButton>
        </div>
      </fieldset>
      <div class="wm-form" :class="{ 'wm-panel-inactive': section !== 'work' }">
      <fieldset v-if="master && linkedAppointment" class="wm-no-print">
        <legend>{{ t('Verknüpfter Werkstatttermin') }}</legend>
        <p>{{ t('Änderungen an Ankunft, Arbeitsbeginn, Arbeitstagen oder Abholung aktualisieren auch die Auftragsplanung.') }}</p>
        <NcButton :disabled="busy" @click="editingAppointment = true">{{ t('Werkstatttermin ändern') }}</NcButton>
      </fieldset>
      <fieldset v-if="master && !linkedAppointment && ['draft', 'open', 'paused'].includes(current.status)" class="wm-no-print">
        <legend>{{ t('Mitarbeiter vorplanen') }}</legend>
        <label>{{ t('Vorgesehener Mitarbeiter') }}
          <select v-model="plannedEmployee" :disabled="busy">
            <option value="">{{ t('Keine Vorplanung') }}</option>
            <option v-if="current.planned_employee_id && !employees.some(e => e.id === current.planned_employee_id && !e.archived)" :value="current.planned_employee_id" disabled>{{ t('Bisher vorgesehener Mitarbeiter ist nicht mehr verfügbar') }}</option>
            <option v-for="e in employees.filter(e => !e.archived)" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <p class="wm-muted">{{ t('Diese Zuordnung ist nur ein Hinweis. Sie reserviert keine Arbeitszeit und verhindert keine Übernahme durch Kollegen.') }}</p>
        <NcButton :disabled="busy || plannedEmployee === (current.planned_employee_id ?? '')" @click="savePlan">{{ t('Vorplanung speichern') }}</NcButton>
      </fieldset>
      <div class="wm-three">
        <div>
          <small>{{ t('Sollzeit') }}</small><strong>{{ current.minutes ? current.minutes + ' min' : '–' }}</strong>
        </div>
        <div>
          <small>{{ t('Geplanter Beginn') }}</small><strong>{{ stamp(current.planned_start) }}</strong>
        </div>
        <div>
          <small>{{ t('Fertig bis') }}</small><strong>{{ stamp(current.due_at) }}</strong>
        </div>
      </div>
      <fieldset v-if="master && linkedAppointment" class="wm-no-print">
        <legend>{{ t('Verknüpfter Werkstatttermin') }}</legend>
        <p>{{ t('Änderungen an Ankunft, Arbeitsbeginn, Arbeitstagen oder Abholung aktualisieren auch die Auftragsplanung.') }}</p>
        <NcButton :disabled="busy" @click="editingAppointment = true">{{ t('Werkstatttermin ändern') }}</NcButton>
      </fieldset>
      <fieldset v-if="master && !linkedAppointment && ['draft', 'open', 'paused'].includes(current.status)" class="wm-no-print">
        <legend>{{ t('Auftragstermin ändern') }}</legend>
        <p class="wm-muted">{{ t('Für einen geplanten Beginn benötigt der Auftrag eine Sollzeit. Werkstatttermine ändern Sie im Terminbuch.') }}</p>
        <label class="wm-check"><input v-model="loaner" type="checkbox" />{{ t('Kunde wünscht einen Ersatzwagen') }}</label><p v-if="loaner" class="wm-muted">{{ t('Der Auftrag hält den Wunsch fest. Die Reservierung erfolgt beim Werkstatttermin im Terminbuch.') }}</p>
        <label>{{ t('Geplante Arbeitsdauer (Minuten)') }}<input v-model.number="scheduleMinutes" type="number" min="1" max="100000" /></label>
        <div class="wm-two"><label>{{ t('Geplanter Beginn') }}<input v-model="scheduleStart" type="datetime-local" /></label><label>{{ t('Fertig bis') }}<input v-model="scheduleEnd" type="datetime-local" :min="scheduleStart" /></label></div>
        <label v-if="error.includes('kapazität') || scheduleReason">{{ t('Begründung für Überbuchung') }}<input v-model="scheduleReason" maxlength="2000" /></label>
        <NcButton :disabled="busy" @click="saveSchedule">{{ t('Auftragstermin speichern') }}</NcButton>
      </fieldset>
      <ul v-if="current.service_lines?.length"><li v-for="(l, i) in current.service_lines" :key="i">{{ l.quantity }} × {{ l.title }} · {{ l.minutes == null ? t('Ohne Zeitvorgabe') : l.quantity * l.minutes + ' min' }}</li></ul>
      <ul v-if="current.steps.length">
        <li v-for="(s, n) in current.steps" :key="n">{{ s }}</li>
      </ul>
      <p v-if="current.pause_reason">
        <strong>{{ t('Pausengrund') }}:</strong> {{ current.pause_reason }}
      </p>
      <fieldset v-if="['open', 'paused', 'active'].includes(current.status)" class="wm-no-print">
        <legend>{{ t('Ihre Arbeit an diesem Auftrag') }}</legend>
        <p class="wm-muted">
          {{
            current.status === 'active'
              ? t(
                  'Wählen Sie Ihren Namen, haken Sie erledigte Schritte ab und ergänzen Sie bei Bedarf eine Notiz. Danach pausieren oder fertig melden.',
                )
              : t(
                  'Wählen Sie zuerst Ihren eigenen Namen. Die Zeit beginnt erst, wenn Sie „Arbeit starten“ oder „Arbeit fortsetzen“ drücken.',
                )
          }}
        </p>
        <label>{{ t('Wer arbeitet an diesem Auftrag?')
          }}<select v-model="employee">
            <option value="">{{ t('Bitte auswählen') }}</option>
            <option v-for="e in employees.filter((x) => !x.archived)" :key="e.id" :value="e.id">
              {{ e.name
              }}{{ active.some((a) => a.employee_id === e.id) ? ' · ' + t('beschäftigt') : '' }}
            </option>
          </select></label>
        <p v-if="!employee" class="wm-inline-hint">
          {{
            t(
              'Bitte zuerst Ihren Namen auswählen. Danach werden die passenden Schaltflächen freigeschaltet.',
            )
          }}
        </p>
        <p
          v-else-if="active.some((a) => a.employee_id === employee && a.order_id !== current.id)"
          class="wm-inline-hint"
        >
          {{
            t(
              'Sie haben bereits einen laufenden Auftrag. Öffnen Sie diesen unter „In Arbeit“ und pausieren oder beenden Sie ihn zuerst.',
            )
          }}
        </p>
        <p v-else-if="running && employee !== running.employee_id" class="wm-inline-hint">
          {{
            t(
              'Diesen Auftrag bearbeitet ein anderer Mitarbeiter. Erst nach einer Pause können Sie ihn übernehmen.',
            )
          }}
        </p>
        <p v-if="running">
          {{ t('In Arbeit bei') }} <strong>{{ employeeName(running.employee_id) }}</strong>
        </p>
        <NcButton
          v-if="['open', 'paused'].includes(current.status)"
          variant="primary"
          :disabled="busy || !employee || active.some((a) => a.employee_id === employee)"
          @click="act('start')"
        >
          {{ current.status === 'paused' ? t('Arbeit fortsetzen') : t('Arbeit starten') }}
        </NcButton>
        <template v-if="current.status === 'active'">
          <strong>{{ t('Was haben Sie erledigt?') }}</strong>
          <div class="wm-checklist">
            <label v-for="(s, n) in current.steps" :key="n" class="wm-check"><input v-model="selectedSteps" type="checkbox" :value="s" />{{ s }}</label>
          </div>
          <div class="wm-chips">
            <NcButton
              v-for="s in snippets.filter((x) => !x.archived)"
              :key="s.id"
              @click="note = [note, s.text].filter(Boolean).join('\n')"
            >
              + {{ s.title }}
            </NcButton>
          </div>
          <label>{{ t('Erledigte Arbeiten / Notizen')
            }}<textarea v-model="note" rows="3" maxlength="10000"></textarea></label><label>{{ t('Pausengrund') }}<input v-model="reason" list="wm-pause" /><datalist
              id="wm-pause"
            >
              <option>Pause</option>
              <option>Warten auf Teile</option>
              <option>Rückfrage</option>
              <option>Feierabend</option>
            </datalist></label>
          <p class="wm-muted">
            {{
              t(
                'Pausieren stoppt die Zeit vorübergehend. Fertig melden stoppt die Zeit und gibt den Auftrag an den Meister zur Prüfung.',
              )
            }}
          </p>
          <div class="wm-actions">
            <NcButton :disabled="busy || employee !== running?.employee_id" @click="act('pause')">
              {{ t('Pausieren') }}
</NcButton><NcButton
              :disabled="busy || employee !== running?.employee_id"
              @click="partForm = !partForm"
            >
              {{ t('Teil anfordern') }}
</NcButton><NcButton
              variant="primary"
              :disabled="busy || employee !== running?.employee_id"
              @click="act('finish')"
            >
              {{ t('Fertig melden') }}
            </NcButton>
          </div>
        </template>
      </fieldset>
      <fieldset v-if="partForm" class="wm-no-print">
        <legend>{{ t('Teileanforderung') }}</legend>
        <p class="wm-muted">
          {{
            t(
              'Der Meister erhält Ihre Anforderung mit Fahrzeug und Auftrag. Wenn Sie ohne das Teil nicht weiterarbeiten können, wählen Sie „Anfordern und pausieren“.',
            )
          }}
        </p>
        <label>{{ t('Teil') }}<input v-model="partTitle" maxlength="255" /></label>
        <div class="wm-two">
          <label>{{ t('Menge') }}<input v-model.number="quantity" type="number" min="1" /></label><label>{{ t('Teilenummer') }}<input v-model="partNumber" maxlength="255" /></label>
        </div>
        <label>{{ t('Dringlichkeit')
          }}<select v-model="partPriority">
            <option value="normal">{{ t('Normal') }}</option>
            <option value="urgent">{{ t('Dringend') }}</option>
          </select></label><label>{{ t('Hinweise') }}<textarea v-model="partNote"></textarea></label><label>{{ t('Foto')
          }}<input type="file" accept="image/jpeg,image/png,image/webp" @change="setPartFile" /></label>
        <div class="wm-actions">
          <NcButton :disabled="busy || !partTitle" @click="requestPart(false)">
            {{ t('Anfordern') }}
</NcButton><NcButton variant="primary" :disabled="busy || !partTitle" @click="requestPart(true)">
            {{ t('Anfordern und pausieren') }}
          </NcButton>
        </div>
      </fieldset>
      <fieldset v-if="master && current.status === 'review'" class="wm-no-print">
        <legend>{{ t('Meisterabnahme') }}</legend>
        <label
          v-for="d in defects.filter(
            (d) => !['resolved', 'dismissed', 'duplicate'].includes(d.status),
          )"
          :key="d.id"
          class="wm-check"
          ><input v-model="resolved" type="checkbox" :value="d.id" />{{ t('Behoben') }}:
          {{ d.description }}</label>
        <p v-if="parts.some((p) => ['requested', 'ordered'].includes(p.status))">
          {{ t('Vor Abnahme offene Teileanforderungen erledigen oder verwerfen.') }}
        </p>
        <NcButton
          variant="primary"
          :disabled="busy || parts.some((p) => ['requested', 'ordered'].includes(p.status))"
          @click="act('approve')"
        >
          {{ t('Abnehmen und abschließen') }}
        </NcButton>
      </fieldset>
      <div v-if="master" class="wm-no-print">
        <NcButton
          v-if="current.status === 'draft'"
          variant="primary"
          :disabled="busy"
          @click="act('release')"
        >
          {{ t('Freigeben') }}
</NcButton><template
          v-if="['draft', 'open', 'paused', 'review', 'completed'].includes(current.status)"
        >
          <label>{{ t('Begründung für Nacharbeit oder Stornierung')
            }}<input v-model="changeReason" maxlength="1000" /></label>
          <div class="wm-actions">
            <NcButton
              v-if="['review', 'completed'].includes(current.status)"
              :disabled="busy || !changeReason"
              @click="act('rework')"
            >
              {{ t('Zur Nacharbeit') }}
</NcButton><NcButton
              v-if="current.status !== 'completed'"
              :disabled="busy || !changeReason"
              @click="act('cancel')"
            >
              {{ t('Stornieren') }}
            </NcButton>
          </div>
        </template>
      </div>
      </div>
      <div class="wm-form" :class="{ 'wm-panel-inactive': section !== 'log' }">
      <section>
        <h3>{{ t('Arbeitsprotokoll') }}</h3>
        <p>
          <strong>{{ t('Istzeit') }}: {{ duration(elapsed) }}</strong><span v-if="current.minutes">
            · {{ t('Abweichung') }}: {{ Math.round(elapsed / 60 - current.minutes) }} min</span>
        </p>
        <article v-for="i in intervals" :key="i.id" class="wm-log">
          <strong>{{ employeeName(i.employee_id) }}</strong> · {{ stamp(i.started) }} —
          {{ i.ended ? stamp(i.ended) : t('läuft') }}
          <p>
            {{ duration((i.ended ?? Date.now() / 1000) - i.started) }}
            <span v-if="!i.ended && Date.now() / 1000 - i.started > 36000" class="wm-error">{{
              t('Lange Buchung – bitte prüfen')
            }}</span>
          </p>
          <ul>
            <li v-for="(s, n) in i.steps" :key="n">{{ s }}</li>
          </ul>
          <p class="wm-preserve">{{ i.note }}</p>
          <NcButton v-if="master && i.ended" class="wm-no-print" @click="correct(i)">
            {{ t('Zeit korrigieren') }}
          </NcButton>
        </article>
        <p v-if="!intervals.length" class="wm-muted">{{ t('Noch keine Arbeitszeit erfasst.') }}</p>
      </section>
      <fieldset v-if="correcting" class="wm-no-print">
        <legend>{{ t('Zeitkorrektur mit Protokoll') }}</legend>
        <div class="wm-two">
          <label>{{ t('Start') }}<input v-model="correctionStart" type="datetime-local" /></label><label>{{ t('Ende') }}<input v-model="correctionEnd" type="datetime-local" /></label>
        </div>
        <label>{{ t('Begründung') }}<input v-model="correctionReason" /></label><NcButton :disabled="busy || !correctionReason" @click="saveCorrection">
          {{ t('Korrektur speichern') }}
        </NcButton>
      </fieldset>
      </div>
      <section :class="{ 'wm-panel-inactive': section !== 'parts' }">
        <h3>{{ t('Teile') }}</h3>
        <article v-for="p in parts" :key="p.id" class="wm-log">
          <strong>{{ p.quantity }} × {{ p.title }}</strong> · {{ p.part_number }}
          <span class="wm-badge" :data-status="p.status">{{ statusText(p.status) }}</span>
          <p>{{ p.note }}</p>
          <div v-if="master" class="wm-actions wm-no-print">
            <NcButton
              v-if="p.status === 'requested'"
              :disabled="busy"
              @click="partStatus(p, 'ordered')"
            >
              {{ t('Bestellt') }}
</NcButton><NcButton
              v-if="p.status === 'ordered'"
              :disabled="busy"
              @click="partStatus(p, 'received')"
            >
              {{ t('Eingetroffen') }}
</NcButton><NcButton
              v-if="['requested', 'ordered'].includes(p.status)"
              :disabled="busy"
              @click="partStatus(p, 'cancelled')"
            >
              {{ t('Verwerfen') }}
            </NcButton>
          </div>
        </article>
        <p v-if="!parts.length" class="wm-muted">{{ t('Keine Teileanforderungen.') }}</p>
      </section>
      <section :class="{ 'wm-panel-inactive': section !== 'files' }">
        <h3>{{ t('Anhänge') }}</h3>
        <div class="wm-chips">
          <NcButton
            v-for="a in attachments.filter((a) => a.ready !== false)"
            :key="a.id"
            @click="download(a)"
          >
            {{ a.name }}
          </NcButton>
        </div>
        <label class="wm-no-print">{{ t('Foto oder PDF hinzufügen (max. 8 MB)')
          }}<input
            :disabled="busy"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            @change="addFile"
        /></label>
      </section>
      <footer class="wm-actions wm-no-print">
        <NcButton :disabled="busy" @click="reload">{{ t('Aktualisieren') }}</NcButton><NcButton v-if="master" @click="printReport()">{{ t('Auftragsbericht drucken') }}</NcButton><NcButton :disabled="busy" @click="close">{{ t('Schließen') }}</NcButton>
      </footer>
    </div>
  </Modal>
  <AppointmentEditor v-if="editingAppointment && linkedAppointment" :appointment="linkedAppointment" :day="linkedAppointment.arrival.slice(0, 10)" @close="editingAppointment = false" @saved="appointmentSaved" />
</template>
