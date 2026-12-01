<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import AppointmentPreview from './AppointmentPreview.vue'
import Modal from './Modal.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { t } from '../format'
import { berlinInput, berlinIso } from '../services'
import type { Appointment, CapacityDay, Order, Vehicle } from '../types'

const props = defineProps<{
  mode: string
  days: CapacityDay[]
  appointments: Appointment[]
  orders: Order[]
  vehicles?: Record<string, Vehicle>
  visibleRecords?: ReadonlySet<Appointment | Order>
  picking?: boolean
  selectedDay?: string
  selectedTime?: string
  locked?: boolean
  availableDay?: (day: CapacityDay) => boolean
  editingId?: string
}>()
const emit = defineEmits<{ day: [string]; appointment: [Appointment]; order: [Order]; slot: [day: string, time: string]; inspect: [day: string] }>()

type Entry = { record: Appointment | Order; time: string; label: string }
const dateObject = (day: string) => new Date(day + 'T12:00:00Z')
const dayName = new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeZone: 'UTC' })
const weekDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekdayLabels = [t('Mo'), t('Di'), t('Mi'), t('Do'), t('Fr'), t('Sa'), t('So')]
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
const timeSelectId = useId()
const quarters = ['00', '15', '30', '45']
const quarterMs = 15 * 60 * 1000
const heading = ref<HTMLElement>()
defineExpose({ focusHeading: () => heading.value?.focus(), showAppointment })
const days = computed(() => {
  const columns = props.days.map(capacity => ({
    capacity, date: capacity.date, day: dateObject(capacity.date), entries: [] as Entry[], occupied: new Set<string>(),
  }))
  const byDate = new Map(columns.map(c => [c.date, c]))
  for (const record of [...props.appointments, ...props.orders]) {
    const appointment = 'arrival' in record
    const start = berlinInput(appointment ? record.arrival : record.planned_start)
    const startDay = start.slice(0, 10)
    // Filtering the visible entries must never turn occupied hours into booking targets.
    if (record.id !== props.editingId && record.status !== 'draft' && record.status !== 'cancelled') {
      const arrivalMinute = Number(start.slice(14, 16))
      if (start) byDate.get(startDay)?.occupied.add(start.slice(11, 14) + quarters[Math.floor(arrivalMinute / 15)])
      const work = appointment ? (record.work_start ?? record.arrival) : record.planned_start
      const workDay = berlinInput(work).slice(0, 10)
      const allocations = appointment ? record.allocations : record.planning_days
      const duration = allocations?.length ? allocations.find(a => a.date === workDay)?.minutes : record.minutes
      if (work && duration && duration > 0) {
        const begin = Date.parse(work)
        const end = begin + duration * 60000
        const first = berlinInput(new Date(Math.floor(begin / quarterMs) * quarterMs).toISOString())
        const last = berlinInput(new Date((Math.ceil(end / quarterMs) - 1) * quarterMs).toISOString())
        for (const column of columns) {
          if (column.date < first.slice(0, 10) || column.date > last.slice(0, 10)) continue
          const from = column.date === first.slice(0, 10) ? Number(first.slice(11, 13)) * 60 + Number(first.slice(14)) : 0
          const through = column.date === last.slice(0, 10) ? Number(last.slice(11, 13)) * 60 + Number(last.slice(14)) : 1425
          for (let m = from; m <= through; m += 15) column.occupied.add(String(Math.floor(m / 60)).padStart(2, '0') + ':' + quarters[(m % 60) / 15])
        }
      }
    }
    if (props.visibleRecords && !props.visibleRecords.has(record)) continue
    const dates = new Set((appointment ? record.allocations : record.planning_days)?.map(a => a.date))
    if (startDay) dates.add(startDay)
    if (appointment && record.loaner_requested && record.pickup && record.status === 'confirmed' && !['collected', 'no_show'].includes(record.stage)) {
      const last = berlinInput(new Date(Date.parse(record.pickup) - 1).toISOString()).slice(0, 10)
      for (const day of byDate.keys()) if (day > startDay && day <= last) dates.add(day)
    }
    for (const day of dates) {
      const time = day === startDay ? start.slice(11, 16) : ''
      const labels = [time, record.title]
      if (!appointment) labels.push(t('Arbeitsauftrag'))
      if (record.loaner_requested) labels.push(t('Ersatzwagen'))
      if (record.status === 'draft') labels.push(t('Entwurf'))
      if (record.status === 'cancelled') labels.push(t('Abgesagt'))
      byDate.get(day)?.entries.push({ record, time, label: labels.filter(Boolean).join(' · ') })
    }
  }
  for (const day of columns) day.entries.sort((a, b) => a.time.localeCompare(b.time) || a.record.title.localeCompare(b.record.title))
  return columns
})
const caption = computed(() => {
  const start = days.value[0]?.day, end = days.value.at(-1)?.day
  if (!start || !end) return ''
  if (props.mode === 'day') return fullDate.format(start)
  return props.mode === 'month' ? monthName.format(start) : weekDate.format(start) + ' – ' + weekDate.format(end) + ' ' + end.getUTCFullYear()
})
const leading = computed(() => days.value.length ? (days.value[0].day.getUTCDay() + 6) % 7 : 0)
const trailing = computed(() => (7 - (leading.value + days.value.length) % 7) % 7)
const hours = computed(() => {
  const entries = days.value.flatMap(d => d.entries)
  const timed = entries.filter(e => e.time).map(e => Number(e.time.slice(0, 2)))
  const first = timed.reduce((min, hour) => Math.min(min, hour), 8)
  const last = timed.reduce((max, hour) => Math.max(max, hour), 17)
  const rows = Array.from({ length: last - first + 1 }, (_, i) => String(first + i).padStart(2, '0'))
  return entries.some(e => !e.time) ? ['', ...rows] : rows
})
function capacityText(d: CapacityDay) {
  if (d.overbooked) return t('Überbucht')
  if (d.closed) return t('Geschlossen')
  return t('{hours} h frei', { hours: (d.free / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 }) })
}
function dayLabel(day: Date, count: number, capacity: CapacityDay) {
  return [fullDate.format(day), t('{count} Einträge', { count }), capacityText(capacity), t('Alle Termine dieses Tages anzeigen')].join(' · ')
}
type CalendarDay = (typeof days.value)[number]
function selectable(d: CalendarDay) {
  if (props.locked || d.capacity.closed) return false
  if (props.availableDay) return props.availableDay(d.capacity)
  return d.capacity.free > 0 && !d.capacity.overbooked && (d.capacity.max_vehicles == null || d.capacity.vehicle_count < d.capacity.max_vehicles)
}
const timesByDay = computed(() => {
  const result = new Map<string, string[]>()
  for (const day of days.value) {
    const times: string[] = []
    if (selectable(day)) {
      for (const hour of hours.value) {
        if (!hour) continue
        if (hour === '02') {
          try { berlinIso(day.date + 'T02:00') } catch { continue }
        }
        for (const minute of quarters) {
          const time = hour + ':' + minute
          if (!day.occupied.has(time)) times.push(time)
        }
      }
    }
    result.set(day.date, times)
  }
  return result
})
function firstTime(d: CalendarDay, hour?: string) {
  const times = timesByDay.value.get(d.date)
  return hour === undefined ? times?.[0] : times?.find(time => time.slice(0, 2) === hour)
}
function slotLabel(d: CalendarDay, time?: string) {
  return [props.picking ? t('Ankunft wählen') : t('Werkstatttermin anlegen'), fullDate.format(d.day), time].join(' · ')
}
const proposal = ref<{ day: string; time: string } | null>(null)
const options = computed(() => proposal.value ? timesByDay.value.get(proposal.value.day) ?? [] : [])
function requestSlot(d: CalendarDay, hour?: string) {
  const time = firstTime(d, hour)
  if (time) proposal.value = { day: d.date, time }
}
function acceptSlot() {
  const slot = proposal.value
  if (!slot || !options.value.includes(slot.time)) return
  proposal.value = null
  emit('slot', slot.day, slot.time)
}
function inspect(day: string) {
  if (props.picking) emit('inspect', day)
  else emit('day', day)
}
const preview = ref<{ id: string; day: string } | null>(null)
const previewAppointment = computed(() => preview.value && props.appointments.find(a => a.id === preview.value?.id))
function showAppointment(a: Appointment, day: string) { preview.value = { id: a.id, day } }
function closePreview() { preview.value = null }
function editPreview(a: Appointment) {
  closePreview()
  emit('appointment', a)
}
function open(e: Entry, day: string) {
  if ('arrival' in e.record) showAppointment(e.record, day)
  else if (props.picking) inspect(day)
  else emit('order', e.record)
}
</script>
<template>
  <section v-if="days.length" class="wm-period" :aria-label="caption">
    <h2 v-if="!picking" ref="heading" tabindex="-1" aria-live="polite">{{ caption }}</h2>
    <p class="wm-calendar-hint">{{ picking ? t('Freie Stelle antippen, um die Ankunft zu übernehmen.') : t('Freie Stelle antippen, um einen Werkstatttermin vorzubereiten.') }}</p>
    <div v-if="mode === 'month'" class="wm-month-grid">
      <span v-for="name in weekdayLabels" :key="name" class="wm-month-weekday">{{ name }}</span>
      <div v-for="i in leading" :key="'before'+i" class="wm-outside-month" aria-hidden="true"></div>
      <article v-for="d in days" :key="d.date" class="wm-month-cell" :class="{ 'wm-closed-cell': d.capacity.closed }">
        <button type="button" class="wm-month-date" :aria-current="d.date === today() ? 'date' : undefined" :aria-label="picking ? fullDate.format(d.day) + ' · ' + t('Ankunftstag wählen') : dayLabel(d.day, d.entries.length, d.capacity)" :aria-pressed="picking ? d.date === selectedDay : undefined" :disabled="picking && (locked || d.capacity.closed)" @click="emit('day', d.date)">
          {{ d.day.getUTCDate() }}<span v-if="d.entries.length" class="wm-mobile-count">{{ d.entries.length }}</span>
        </button>
        <small class="wm-month-capacity" :class="{ 'wm-calendar-warning': d.capacity.overbooked }">{{ capacityText(d.capacity) }}</small>
        <small v-if="(d.capacity.loaner_peak ?? 0) > (d.capacity.loaner_count ?? 0)" class="wm-calendar-warning">{{ t('Ersatzwagen überbucht') }}</small>
        <button v-for="e in d.entries.slice(0, 2)" :key="e.record.id" type="button" class="wm-event" :data-status="e.record.status" :title="e.label" @click="open(e, d.date)">{{ e.label }}</button>
        <button v-if="d.entries.length > 2" type="button" class="wm-more-events" @click="inspect(d.date)">{{ t('+{count} weitere', { count: d.entries.length - 2 }) }}</button>
        <button v-if="firstTime(d)" type="button" class="wm-slot wm-month-slot" :aria-label="slotLabel(d, firstTime(d))" @click="requestSlot(d)"><span aria-hidden="true">+</span></button>
      </article>
      <div v-for="i in trailing" :key="'after'+i" class="wm-outside-month" aria-hidden="true"></div>
    </div>
    <div v-else class="wm-week-scroll" tabindex="0" role="region" :aria-label="mode === 'day' ? t('Tageskalender mit Uhrzeiten') : t('Wochenkalender mit Uhrzeiten')">
      <table :class="['wm-week-table', { 'wm-one-day-table': mode === 'day' }]">
        <thead>
          <tr>
            <th scope="col">{{ t('Zeit') }}</th>
          <th v-for="d in days" :key="d.date" scope="col" :class="{ 'wm-closed-cell': d.capacity.closed }">
            <button type="button" class="wm-week-date" :aria-current="d.date === today() ? 'date' : undefined" :aria-label="picking ? fullDate.format(d.day) + ' · ' + t('Ankunftstag wählen') : dayLabel(d.day, d.entries.length, d.capacity)" :aria-pressed="picking ? d.date === selectedDay : undefined" :disabled="picking && (locked || d.capacity.closed)" @click="emit('day', d.date)">
              <span>{{ dayName.format(d.day) }}</span><strong>{{ weekDate.format(d.day) }}</strong>
            </button>
            <small :class="{ 'wm-calendar-warning': d.capacity.overbooked }">{{ capacityText(d.capacity) }}</small>
            <small v-if="d.capacity.loaner_peak" :class="{ 'wm-calendar-warning': d.capacity.loaner_peak > (d.capacity.loaner_count ?? 0) }">{{ t('Ersatzwagen') }} {{ d.capacity.loaner_peak }}/{{ d.capacity.loaner_count }}</small>
          </th>
        </tr>
        </thead>
        <tbody>
          <tr v-for="hour in hours" :key="hour">
            <th scope="row">{{ hour ? hour + ':00' : t('Ohne Uhrzeit') }}</th>
          <td v-for="d in days" :key="d.date" :class="{ 'wm-closed-cell': d.capacity.closed, 'wm-hour-unavailable': hour && !firstTime(d, hour) }">
            <button v-for="e in d.entries.filter(x => x.time.slice(0, 2) === hour)" :key="e.record.id" type="button" class="wm-event" :data-status="e.record.status" :title="e.label" @click="open(e, d.date)">{{ e.label }}</button>
            <button v-if="firstTime(d, hour)" type="button" class="wm-slot wm-week-slot" :aria-label="slotLabel(d, firstTime(d, hour))" :aria-pressed="picking ? d.date === selectedDay && selectedTime?.slice(0, 2) === hour : undefined" @click="requestSlot(d, hour)"><span aria-hidden="true">+</span></button>
          </td>
        </tr>
        </tbody>
      </table>
    </div>
    <AppointmentPreview v-if="preview && previewAppointment" :appointment="previewAppointment" :day="preview.day" :vehicle="vehicles?.[previewAppointment.vehicle_id]" @close="closePreview" @edit="editPreview(previewAppointment)">
      <slot name="actions" :appointment="previewAppointment" :close="closePreview" />
    </AppointmentPreview>
    <Modal v-if="proposal" :title="picking ? t('Ankunftszeit wählen') : t('Hier einen Werkstatttermin anlegen?')" @close="proposal = null">
      <div class="wm-form">
        <p>{{ fullDate.format(dateObject(proposal.day)) }}</p>
        <label :for="timeSelectId">{{ t('Ankunftszeit') }}</label>
        <select :id="timeSelectId" v-model="proposal.time"><option v-for="time in options" :key="time" :value="time">{{ time }}</option></select>
        <p v-if="!options.includes(proposal.time)" role="status">{{ t('Die vorgeschlagene Zeit ist inzwischen belegt. Bitte eine andere Zeit wählen.') }}</p>
        <div class="wm-actions"><NcButton type="button" @click="proposal = null">{{ t('Abbrechen') }}</NcButton><NcButton type="button" variant="primary" :disabled="!options.includes(proposal.time)" @click="acceptSlot">{{ picking ? t('Zeit übernehmen') : t('Termin vorbereiten') }}</NcButton></div>
      </div>
    </Modal>
  </section>
</template>
