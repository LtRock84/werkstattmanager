<script setup lang="ts">
import { computed, onMounted, ref, watch, nextTick } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import SectionNav from './SectionNav.vue'
import Modal from './Modal.vue'
import EntityEditor from './EntityEditor.vue'
import LoanerAvailability from './LoanerAvailability.vue'
import AppointmentCalendar from './AppointmentCalendar.vue'
import ServicePicker from './ServicePicker.vue'
import ReceptionChecklist from './ReceptionChecklist.vue'
import ExistingWorkNotice from './ExistingWorkNotice.vue'
import { all, get, command, message } from '../api'
import { useDirtySnapshot } from '../dirty'
import { t, stamp, vehicleLabel } from '../format'
import { lineMinutes, berlinInput, berlinIso } from '../services'
import { emptyChecklist, followUpWork, freePlanningDays, shiftBookDay } from '../planning'
import type { Appointment, Vehicle, Customer, ServiceLine, Allocation, Row, BookView, CapacityDay } from '../types'
const props = defineProps<{ appointment?: Appointment; initialVehicle?: Vehicle; initialTime?: string; copyFrom?: Appointment; day: string; reception?: boolean }>()
const pendingWork = ref(false)
const emit = defineEmits<{ close: []; saved: [appointment: Appointment]; calendarChanged: [] }>()
const original = props.appointment
const loanerOverride = ref<{ occupied: number; count: number } | null>(null), availabilityRevision = ref(0)
const loaner = ref(original?.loaner_requested ?? false)
const copied = props.copyFrom ? followUpWork(props.copyFrom) : undefined
const vehicle = ref(original?.vehicle_id ?? copied?.vehicle_id ?? props.initialVehicle?.id ?? ''), title = ref(original?.title ?? copied?.title ?? ''), email = ref(original?.customer_email ?? '')
const arrival = ref(original ? berlinInput(original.arrival) : props.day + 'T' + (props.initialTime ?? '08:00')), start = ref(berlinInput(original?.work_start)), pickup = ref(berlinInput(original?.pickup))
const lines = ref<ServiceLine[]>(JSON.parse(JSON.stringify(original?.service_lines ?? copied?.service_lines ?? []))), minutes = ref<number | null>(original?.minutes ?? copied?.minutes ?? null)
const checklist = ref({ ...emptyChecklist(), ...original?.checklist })
const suggested = ref<CapacityDay[] | null>(null), finding = ref(false)
let suggestionRevision = 0
async function findFreeDays() {
  const day = arrival.value.slice(0, 10), n = ++suggestionRevision
  finding.value = true; error.value = ''
  try { const result = await get<BookView>(`/api/v1/appointments?from=${day}&to=${shiftBookDay(day, 'day', 13)}`); if (n === suggestionRevision) suggested.value = freePlanningDays(result.days, minutes.value) }
  catch (e) { if (n === suggestionRevision) error.value = message(e) }
  finally { finding.value = false }
}
function chooseDay(day: string, time?: string) {
  const previous = arrival.value.slice(0, 10)
  if (day === previous) {
    if (time) {
      arrival.value = day + 'T' + time
      if (start.value && start.value < arrival.value) start.value = ''
      if (pickup.value && pickup.value < arrival.value) pickup.value = ''
    }
    return
  }
  if (allocations.value.length === 1 && allocations.value[0].date === previous) allocations.value[0].date = day
  arrival.value = day + 'T' + (time || arrival.value.slice(11) || '08:00')
  start.value = ''; pickup.value = ''; suggested.value = null
}
const allocations = ref<Allocation[]>(JSON.parse(JSON.stringify(original?.allocations ?? []))), reason = ref(original?.override_reason ?? ''), note = ref(original?.note ?? ''), reminder = ref(original?.reminder ?? false), notifyReady = ref(original?.notify_ready ?? false), stage = ref(original?.stage ?? 'planned')
watch([arrival, minutes, allocations], () => { ++suggestionRevision; suggested.value = null }, { deep: true })
const vehicles = ref<Vehicle[]>([]), customers = ref<Customer[]>([]), error = ref(''), busy = ref(false), inlineEditor = ref<'customers' | 'vehicles' | null>(null)
const customerId = ref(''), cancelOpen = ref(false), cancelPrompt = ref<HTMLDivElement | null>(null)
const section = ref(original ? 'review' : 'vehicle'), dateFirst = ref(false)
const labels: Record<string, string> = { vehicle: t('Fahrzeug'), work: t('Arbeiten'), time: t('Termin'), review: t('Prüfen') }
const route = computed(() => dateFirst.value ? ['time', 'vehicle', 'work', 'review'] : ['vehicle', 'work', 'time', 'review'])
const steps = computed(() => route.value.map((key, index) => [key, (index + 1) + '. ' + labels[key]]))
const stepIndex = computed(() => route.value.indexOf(section.value))
const query = ref('')
function searchable(value: string) {
  return value.toLocaleLowerCase('de').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}
const words = computed(() => searchable(query.value).split(/\s+/).filter(Boolean))
function matches(...fields: (string | null | undefined)[]) {
  const values = fields.filter((field): field is string => !!field).map(searchable)
  return words.value.every(word => values.some(value => value.includes(word) || value.replaceAll(' ', '').includes(word)))
}
const contacts = computed(() => new Map(customers.value.filter(c => !c.archived).map(c => [c.id, c])))
const activeVehicles = computed(() => vehicles.value.filter(v => !v.archived))
const vehicleChoices = computed(() => activeVehicles.value.filter(v => !customerId.value || v.customer_id === customerId.value))
const resultLimit = ref(8)
const searching = computed(() => !!query.value.trim())
interface SearchHit { kind: 'customer' | 'vehicle'; id: string; label: string; detail: string }
function contactFields(c?: Customer) { return [c?.name, c?.contact, c?.email, c?.stakis_customer_number] }
const searchResults = computed(() => {
  const hits: SearchHit[] = []
  if (!words.value.length) return hits
  for (const c of contacts.value.values()) {
    if (matches(...contactFields(c))) hits.push({ kind: 'customer', id: c.id, label: c.name, detail: [t('Kontakt'), c.contact || c.email].filter(Boolean).join(' · ') })
  }
  for (const v of activeVehicles.value) {
    const owner = contacts.value.get(v.customer_id ?? '')
    if (matches(v.plate, v.number, v.make, v.model, v.vin, ...contactFields(owner))) {
      hits.push({ kind: 'vehicle', id: v.id, label: vehicleLabel(v), detail: [t('Fahrzeug'), owner?.name, v.number, v.vin].filter(Boolean).join(' · ') })
    }
  }
  return hits
})
watch(query, () => { resultLimit.value = 8 })
function chooseResult(hit: SearchHit) {
  if (hit.kind === 'customer') pickCustomer(hit.id)
  else {
    customerId.value = ''
    vehicle.value = hit.id
    query.value = ''
  }
  error.value = ''
}
function enterSearch() {
  if (!searching.value) return
  if (searchResults.value.length === 1) chooseResult(searchResults.value[0])
  else form.value?.querySelector<HTMLButtonElement>('.wm-intake-hits button')?.focus()
}
function pickCustomer(id: string) {
  customerId.value = id; query.value = ''
  const choices = vehicleChoices.value
  if (!choices.some(v => v.id === vehicle.value)) vehicle.value = choices.length === 1 ? choices[0].id : ''
}
function localStamp(value: string) {
  try { return stamp(berlinIso(value)) } catch { return value.replace('T', ' ') }
}
function startWithDay() { dateFirst.value = true; go('time') }
function go(key: string) { section.value = key; error.value = '' }
const form = ref<HTMLFormElement>()
async function validate(key: string, confirmed: boolean) {
  let problem = ''
  if (key === 'vehicle' && searching.value) problem = t('Bitte einen Treffer auswählen oder die Suche leeren.')
  else if (key === 'vehicle' && !vehicle.value) problem = t('Bitte ein Fahrzeug für den Termin auswählen.')
  if (key === 'work') {
    if (!title.value.trim()) problem = t('Bitte eine Terminbezeichnung eingeben oder eine Arbeit auswählen.')
    else if (pendingWork.value) problem = t('Bitte die angefangene eigene Arbeit übernehmen oder die Eingabe leeren.')
    else if (confirmed && (!minutes.value || lines.value.some(l => !l.minutes))) problem = t('Bitte die Arbeitsdauer ergänzen.')
  }
  if (key === 'time' && !arrival.value) problem = t('Bitte die Ankunft eingeben.')
  const invalid = form.value?.querySelector<HTMLElement>('[data-step="' + key + '"] :invalid')
  if (!problem && !invalid) return true
  go(key); error.value = problem || t('Bitte die markierte Eingabe prüfen.')
  await nextTick()
  if (invalid instanceof HTMLInputElement || invalid instanceof HTMLSelectElement) invalid.reportValidity()
  return false
}
async function advance() {
  if (section.value === 'review') { await save('confirmed'); return }
  if (await validate(section.value, false)) go(route.value[stepIndex.value + 1])
}
function askCancel() { cancelOpen.value = true; void nextTick(() => cancelPrompt.value?.focus()) }
const { dirty } = useDirtySnapshot(() => ({ loaner: loaner.value, vehicle: vehicle.value, title: title.value, email: email.value, arrival: arrival.value, start: start.value, pickup: pickup.value, lines: lines.value, minutes: minutes.value, allocations: allocations.value, reason: reason.value, note: note.value, reminder: reminder.value, notifyReady: notifyReady.value, stage: stage.value, checklist: checklist.value }))
async function cancel() {
  if (!original || busy.value) return
  busy.value = true; error.value = ''
  try { const saved = await command<Appointment>('/api/v1/appointments', { ...original, status: 'cancelled' }); emit('saved', saved) } catch (e) { error.value = message(e) } finally { busy.value = false }
}
const selectedVehicle = computed(() => vehicles.value.find(v => v.id === vehicle.value))
let automaticTitle = lines.value.map(l => l.title).join(' / ').slice(0, 255)
watch(lines, v => { minutes.value = v.length ? lineMinutes(v) : null; const next = v.map(l => l.title).join(' / ').slice(0, 255); if (!title.value.trim() || title.value === automaticTitle) title.value = next; automaticTitle = next }, { deep: true })
watch(vehicle, () => { const c = customers.value.find(c => c.id === selectedVehicle.value?.customer_id); email.value = c?.email ?? '' })
onMounted(async () => { try { [vehicles.value, customers.value] = await Promise.all([all('vehicles'), all('customers')]); if (copied || props.initialVehicle) email.value = customers.value.find(c => c.id === selectedVehicle.value?.customer_id)?.email ?? '' } catch (e) { error.value = message(e) } })
const calendar = ref<InstanceType<typeof AppointmentCalendar>>()
const calendarVehicles = computed(() => Object.fromEntries(vehicles.value.map(v => [v.id, v])))
const otherAppointment = ref<Appointment | null>(null)
function editFromCalendar(a: Appointment) {
  if (a.id === original?.id) go('work')
  else otherAppointment.value = a
}
function refreshCalendar() {
  void calendar.value?.reload()
  emit('calendarChanged')
}
function inlineSaved(row: Row) {
  if (inlineEditor.value === 'customers') {
    const customer = row as Customer
    customers.value.unshift(customer)
    pickCustomer(customer.id); email.value = customer.email ?? ''
    inlineEditor.value = 'vehicles'
  } else {
    const added = row as Vehicle
    vehicles.value.unshift(added); query.value = ''
    customerId.value = added.customer_id ?? ''; vehicle.value = added.id
    inlineEditor.value = null
  }
}
async function save(status: Appointment['status']) {
  if (busy.value) return
  for (const key of route.value) if (!await validate(key, status === 'confirmed')) return
  if (busy.value) return
  error.value = ''; busy.value = true
  try {
    const saved = await command<Appointment>('/api/v1/appointments', { loaner_requested: loaner.value, loaner_override: loaner.value ? loanerOverride.value : null, id: original?.id, version: original?.version, vehicle_id: vehicle.value, title: title.value, customer_email: email.value, arrival: berlinIso(arrival.value), work_start: berlinIso(start.value), pickup: berlinIso(pickup.value), service_lines: lines.value, minutes: minutes.value, allocations: allocations.value, override_reason: reason.value, note: note.value, reminder: reminder.value, notify_ready: notifyReady.value, stage: stage.value, checklist: checklist.value, status })
    emit('saved', saved)
  } catch (e) { error.value = message(e); availabilityRevision.value++ } finally { busy.value = false }
}
</script>
<template>
  <Modal :section-key="section" :title="original ? t('Werkstatttermin bearbeiten') : t('Werkstatttermin anlegen')" :dirty="dirty || pendingWork" :locked="busy" @close="!busy && emit('close')">
    <template #navigation><SectionNav v-if="!cancelOpen" :model-value="section" :options="steps" :label="t('Schritte zum Werkstatttermin')" @update:model-value="go" /></template>
    <div v-if="cancelOpen" ref="cancelPrompt" tabindex="-1" class="wm-guide" role="group" :aria-label="t('Terminabsage bestätigen')">
<h3>{{ t('Diesen gespeicherten Termin absagen?') }}</h3><p>{{ original?.title }} · {{ original?.customer_email || t('Keine Kunden-E-Mail hinterlegt') }}</p><p>{{ t('Der Kalendertermin wird abgesagt. Bei hinterlegter E-Mail erhält der Kunde eine Absage. Ungespeicherte Änderungen werden verworfen.') }}</p><NcButton :disabled="busy" @click="cancelOpen = false">{{ t('Weiter bearbeiten') }}</NcButton><NcButton :disabled="busy" variant="error" @click="cancel">{{ t('Absage bestätigen') }}</NcButton>
<p v-if="error" role="alert">{{ error }}</p>
</div>
    <form v-show="!cancelOpen" ref="form" novalidate class="wm-form" @submit.prevent="advance">
<p v-if="copied" class="wm-guide">{{ t('Folgetermin vorbereitet. Fahrzeug und Arbeiten sind übernommen; bitte neuen Tag, Zeiten und aktuelle Kundenadresse prüfen. Bisher wurde nichts gespeichert oder versendet.') }}</p>
      <p v-if="original?.order_id" class="wm-guide">{{ t('Es gibt bereits einen Arbeitsauftrag. Zeitplanung und Ersatzwagenwunsch werden in den verknüpften Auftrag übernommen.') }}</p>
      <p v-if="initialTime && section === 'vehicle'" class="wm-guide">{{ t('Gewählte Ankunft') }} · {{ localStamp(arrival) }}</p>
      <section v-show="section === 'vehicle'" data-step="vehicle" class="wm-form">
        <h3>{{ t('Für welches Fahrzeug ist der Termin?') }}</h3>
        <template v-if="!original?.order_id">
          <label>{{ t('Fahrzeug, Firma oder Kunde suchen') }}<input v-model="query" type="search" :placeholder="t('Kennzeichen, Name, Kundennummer oder FIN')" @keydown.enter.prevent="enterSearch" /></label>
          <template v-if="searching">
            <p role="status">{{ searchResults.length ? t('{count} Treffer', { count: searchResults.length }) : t('Keine passenden Fahrzeuge oder Kontakte gefunden.') }}</p>
            <ul v-if="searchResults.length" class="wm-intake-hits">
              <li v-for="hit in searchResults.slice(0, resultLimit)" :key="hit.kind + hit.id"><button type="button" @click="chooseResult(hit)"><strong>{{ hit.label }}</strong><small v-if="hit.detail">{{ hit.detail }}</small></button></li>
            </ul>
            <NcButton v-if="searchResults.length > resultLimit" @click="resultLimit += 8">{{ t('Weitere Treffer anzeigen') }}</NcButton>
          </template>
          <template v-else>
          <p v-if="customerId" class="wm-actions"><strong>{{ contacts.get(customerId)?.name }}</strong><NcButton @click="customerId = ''">{{ t('Alle Fahrzeuge anzeigen') }}</NcButton></p>
          <label>{{ t('Fahrzeug (Pflichtfeld)') }}<select v-model="vehicle" required><option value="">{{ t('Bitte auswählen') }}</option><option v-if="selectedVehicle && !vehicleChoices.some(v => v.id === vehicle)" :value="vehicle">{{ vehicleLabel(selectedVehicle) }} · {{ t('Ausgewählt') }}</option><option v-for="v in vehicleChoices" :key="v.id" :value="v.id">{{ vehicleLabel(v) }}</option></select></label>
          <p v-if="!vehicleChoices.length">{{ customerId ? t('Für diesen Kontakt ist kein aktives Fahrzeug hinterlegt.') : t('Kein aktives Fahrzeug vorhanden.') }}</p>
          </template>
          <div v-if="!reception" class="wm-actions"><NcButton @click="inlineEditor = 'customers'">+ {{ t('Neuer Kunde') }}</NcButton><NcButton @click="inlineEditor = 'vehicles'">+ {{ t('Neues Fahrzeug') }}</NcButton></div>
        </template>
        <strong v-else>{{ vehicleLabel(selectedVehicle) }}</strong>
        <ExistingWorkNotice v-if="!reception" :vehicle-id="vehicle" :exclude-order-id="original?.order_id" />
        <NcButton v-if="!original && !dateFirst" @click="startWithDay">{{ t('Zuerst einen Tag wählen') }}</NcButton>
      </section>
      <section v-show="section === 'work'" data-step="work" class="wm-form">
      <ServicePicker v-model="lines" :hide-prices="reception" :vehicle-class="selectedVehicle?.vehicle_class ?? 'car'" @draft-change="pendingWork = $event" />
      <label>{{ t('Terminbezeichnung (Pflichtfeld)') }}<input v-model="title" required maxlength="255" /></label>
      <label>{{ t('Gesamte Arbeitsdauer in Minuten') }}<input v-model.number="minutes" type="number" min="1" max="100000" :readonly="!!lines.length" /></label>
      </section>
      <section v-show="section === 'time'" data-step="time" class="wm-form">
      <AppointmentCalendar ref="calendar" :vehicles="calendarVehicles" :time="arrival.slice(11)" :reception="reception" :day="arrival.slice(0, 10)" :minutes="minutes" :appointment-id="original?.id" :multiday="allocations.length > 1 || (allocations.length === 1 && allocations[0].date !== arrival.slice(0, 10))" @edit="editFromCalendar" @choose="chooseDay" />
      <div class="wm-two"><label>{{ t('Ankunft / Fahrzeugannahme') }}<input v-model="arrival" type="datetime-local" required /></label><label>{{ t('Zugesagte Abholung (optional)') }}<input v-model="pickup" type="datetime-local" :min="arrival" /></label></div>
      <label class="wm-check"><input v-model="loaner" type="checkbox" />{{ t('Ersatzwagen dazubuchen') }}</label>
      <LoanerAvailability v-if="loaner" :id="original?.id" :arrival="arrival" :pickup="pickup" :revision="availabilityRevision" :master="!reception" @acknowledge="loanerOverride = $event" />
      <label>{{ t('Arbeitsbeginn (optional)') }}<input v-model="start" type="datetime-local" :min="arrival" /></label>
      <small>{{ t('Alle Zeiten gelten für Berlin. Bei der Wahl eines anderen Kalendertags bitte Arbeitsbeginn und Abholung erneut festlegen.') }}</small>
      <details v-if="!original && !allocations.length" class="wm-help">
<summary>{{ t('Freie Tage für diese Arbeiten suchen') }}</summary>
        <NcButton :disabled="finding || !minutes || !arrival" @click="findFreeDays">{{ finding ? t('Freie Tage werden gesucht …') : t('Passende freie Tage finden') }}</NcButton>
        <p>{{ t('Prüft die nächsten 14 Tage ab Ankunft auf Arbeitszeit und Fahrzeuglimit. Keine Reservierung und keine zugesicherte Uhrzeit. Übernahme ändert den Ankunftstag; Arbeitsbeginn und Abholung bitte neu festlegen.') }}</p>
        <div v-if="suggested" role="status"><p v-if="!suggested.length">{{ t('Kein passender Tag im Suchzeitraum. Anderes Datum oder Mehrtagesplanung wählen.') }}</p><div class="wm-actions"><NcButton v-for="d in suggested" :key="d.date" @click="chooseDay(d.date)">{{ new Date(d.date + 'T12:00:00Z').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) }} · {{ d.free }} {{ t('Minuten frei') }}</NcButton></div></div>
      </details>
      <details class="wm-help">
<summary>{{ t('Arbeit auf mehrere Tage verteilen') }}</summary><p>{{ t('Ohne Aufteilung zählt die gesamte Dauer am Tag des Arbeitsbeginns, sonst am Ankunftstag. Die Summe der Tage muss der Gesamtdauer entsprechen.') }}</p>
        <div v-for="(a, i) in allocations" :key="i" class="wm-two"><label>{{ t('Tag') }}<input v-model="a.date" type="date" /></label><label>{{ t('Arbeitsminuten') }}<input v-model.number="a.minutes" type="number" min="1" /></label><NcButton @click="allocations.splice(i, 1)">{{ t('Tag entfernen') }}</NcButton></div>
        <NcButton @click="allocations.push({ date: arrival.slice(0, 10), minutes: minutes ?? 60 })">+ {{ t('Planungstag hinzufügen') }}</NcButton>
      </details>
      </section>
      <section v-show="section === 'review'" data-step="review" class="wm-form">
      <h3>{{ t('Termin prüfen') }}</h3>
      <dl class="wm-intake-summary">
        <dt>{{ t('Fahrzeug') }}</dt><dd>{{ selectedVehicle ? vehicleLabel(selectedVehicle) : '–' }}</dd>
        <dt>{{ t('Arbeiten') }}</dt><dd>{{ title || '–' }}<span v-if="minutes"> · {{ minutes }} min</span></dd>
        <dt>{{ t('Ankunft') }}</dt><dd>{{ localStamp(arrival) }}</dd>
        <dt v-if="pickup">{{ t('Abholung') }}</dt><dd v-if="pickup">{{ localStamp(pickup) }}</dd>
        <dt>{{ t('Ersatzwagen') }}</dt><dd>{{ loaner ? t('Gewünscht') : t('Keiner gewünscht') }}</dd>
      </dl>
      <label>{{ t('E-Mail des Kunden (optional)') }}<input v-model="email" type="email" maxlength="255" /></label><p>{{ t('Mit „Termin bestätigen“ wird eine Bestätigung mit Kalenderdatei versendet. Ein Entwurf versendet nichts.') }}</p>
      <details class="wm-help">
<summary>{{ t('Erinnerung und Abholcode') }}</summary>
      <label class="wm-check"><input v-model="reminder" type="checkbox" />{{ t('Erinnerung 24 Stunden vorher senden') }}</label>
      <label class="wm-check"><input v-model="notifyReady" type="checkbox" />{{ t('Abholcode per E-Mail senden und bei Abholbereitschaft erneut senden') }}</label>
      <p class="wm-muted">{{ t('Nur mit dieser Auswahl enthält die Terminbestätigung den übertragbaren QR-Code. Eine aktivierte Erinnerung und die spätere Abholbereit-Nachricht verwenden denselben Code. Drucken und manueller Versand bleiben in der Auftragsansicht möglich.') }}</p>
      </details>
      <details v-if="!reception" class="wm-help">
<summary>{{ t('Werkstattstatus und interne Hinweise') }}</summary>
      <label>{{ t('Stand des Termins') }}<select v-model="stage"><option value="planned">{{ t('Bestätigt – Fahrzeug noch nicht eingetroffen') }}</option><option value="arrived">{{ t('Fahrzeug eingetroffen') }}</option><option value="parts_missing">{{ t('Teile fehlen') }}</option><option value="customer_question">{{ t('Rückfrage beim Kunden') }}</option><option value="ready">{{ t('Abholbereit') }}</option><option value="collected">{{ t('Abgeholt') }}</option><option value="no_show">{{ t('Nicht erschienen') }}</option></select></label>
      <label v-if="!reception">{{ t('Interne Hinweise') }}<textarea v-model="note" maxlength="10000" rows="3"></textarea></label>
      <ReceptionChecklist v-if="!reception" v-model="checklist" />
      <label v-if="!reception">{{ t('Begründung für Überbuchung (nur bei Bedarf)') }}<textarea v-model="reason" maxlength="2000" rows="2"></textarea></label>
      </details>
      </section>
      <p v-if="error" role="alert" class="wm-error">{{ error }}</p>
      <footer class="wm-actions wm-sticky-actions">
        <NcButton v-if="stepIndex > 0" :disabled="busy" @click="go(route[stepIndex - 1])">{{ t('Zurück') }}</NcButton>
        <template v-if="section === 'review'">
          <NcButton v-if="!original || original.status === 'draft'" :disabled="busy" @click="save('draft')">{{ t('Entwurf speichern') }}</NcButton>
          <NcButton v-if="original && original.status !== 'cancelled'" :disabled="busy" @click="askCancel">{{ t('Termin absagen') }}</NcButton>
          <NcButton variant="primary" :disabled="busy || original?.status === 'cancelled'" type="submit">{{ busy ? t('Wird gespeichert …') : original ? t('Terminänderungen speichern') : t('Termin speichern & bestätigen') }}</NcButton>
        </template>
        <NcButton v-else type="submit" variant="primary" :disabled="busy">{{ t('Weiter') }} · {{ labels[route[stepIndex + 1]] }}</NcButton>
      </footer>
    </form>
    <EntityEditor v-if="inlineEditor" :key="inlineEditor" :kind="inlineEditor" :customer-id="inlineEditor === 'vehicles' ? customerId : undefined" @close="inlineEditor = null" @saved="inlineSaved" />
  </Modal>
  <AppointmentEditor v-if="otherAppointment" :key="otherAppointment.id" :appointment="otherAppointment" :day="berlinInput(otherAppointment.arrival).slice(0, 10)" :reception="reception" @calendar-changed="refreshCalendar" @saved="otherAppointment = null; refreshCalendar()" @close="otherAppointment = null" />
</template>
