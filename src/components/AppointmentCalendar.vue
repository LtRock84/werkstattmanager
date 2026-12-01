<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import DayCapacitySummary from './DayCapacitySummary.vue'
import BookCalendar from './BookCalendar.vue'
import SectionNav from './SectionNav.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { get, message } from '../api'
import { t, stamp } from '../format'
import { bookRange, shiftBookDay } from '../planning'
import { berlinInput } from '../services'
import type { BookView, CapacityDay, Appointment, Vehicle } from '../types'
const props = defineProps<{ day: string; time?: string; vehicles?: Record<string, Vehicle>; reception?: boolean; minutes: number | null; appointmentId?: string; multiday?: boolean }>()
const emit = defineEmits<{ choose: [day: string, time?: string]; edit: [Appointment] }>()
const browsing = ref(props.day), book = ref<BookView | null>(null), busy = ref(false), error = ref('')
const mode = ref('week')
const grid = ref<InstanceType<typeof BookCalendar>>()
const modes = [['day', t('Tag')], ['week', t('Woche')], ['month', t('Monat')]]
const range = computed(() => bookRange(browsing.value, mode.value))
const activeDay = computed(() => book.value?.days?.find(d => d.date === browsing.value) ?? book.value?.days?.[0])
const caption = computed(() => {
  if (!range.value.length) return ''
  const format = (day: string, opts: Intl.DateTimeFormatOptions) => new Date(day + 'T12:00:00Z').toLocaleDateString('de-DE', opts)
  if (mode.value === 'month') return format(browsing.value, { month: 'long', year: 'numeric' })
  if (mode.value === 'day') return label(browsing.value)
  return format(range.value[0], { day: 'numeric', month: 'short' }) + ' – ' + format(range.value[1], { day: 'numeric', month: 'short', year: 'numeric' })
})
const previousLabel = computed(() => mode.value === 'week' ? t('Vorherige Kalenderwoche') : mode.value === 'month' ? t('Vorheriger Monat') : t('Vorheriger Tag'))
const nextLabel = computed(() => mode.value === 'week' ? t('Nächste Kalenderwoche') : mode.value === 'month' ? t('Nächster Monat') : t('Nächster Tag'))
let revision = 0
async function load() {
  const n = ++revision; book.value = null; error.value = ''
  if (range.value.length !== 2) { error.value = t('Bitte ein gültiges Kalenderdatum wählen.'); busy.value = false; return }
  busy.value = true
  try { const r = await get<BookView>(`/api/v1/appointments?from=${range.value[0]}&to=${range.value[1]}`); if (n === revision) book.value = r }
  catch (e) { if (n === revision) error.value = message(e) }
  finally { if (n === revision) busy.value = false }
}
defineExpose({ reload: load })
watch(() => props.day, day => { if (day) browsing.value = day })
watch(() => range.value.join(), load, { immediate: true })
onBeforeUnmount(() => { ++revision })
function move(n: number) { browsing.value = shiftBookDay(browsing.value, mode.value, n) }
function choose(d: CapacityDay) {
  browsing.value = d.date
  if (!props.multiday && !d.closed) emit('choose', d.date)
}
function chooseSlot(day: string, time: string) {
  browsing.value = day
  emit('choose', day, time)
}
function inspectDay(day: string) { browsing.value = day; mode.value = 'day' }
function chooseDate(day: string) {
  const capacity = book.value?.days.find(d => d.date === day)
  if (capacity) choose(capacity)
}
function entries(day: string) {
  return (book.value?.items ?? []).filter(a => a.status !== 'cancelled' && (berlinInput(a.arrival).slice(0, 10) === day || a.allocations.some(d => d.date === day))).sort((a, b) => a.arrival.localeCompare(b.arrival) || a.id.localeCompare(b.id))
}
function label(day: string) { return new Date(day + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }) }
function fits(d: CapacityDay) {
  const a = book.value?.items.find(a => a.id === props.appointmentId && a.status === 'confirmed')
  const own = a?.allocations.filter(x => x.date === d.date).reduce((sum, x) => sum + x.minutes, 0) ?? 0
  return !d.closed && d.free + own > 0 && (props.minutes == null || d.free + own >= props.minutes) && (d.max_vehicles == null || d.vehicle_count < d.max_vehicles || (!!a?.vehicle_id && entries(d.date).some(x => x.id === a.id)))
}
</script>
<template>
  <section class="wm-intake-calendar" :aria-label="t('Kalender und freie Tageskapazität')" :aria-busy="busy">
    <h3>{{ t('Freien Termin im Kalender wählen') }}</h3>
    <SectionNav v-model="mode" :options="modes" :label="t('Kalenderansicht wählen')" />
    <div class="wm-intake-toolbar">
      <button type="button" :aria-label="previousLabel" @click="move(-1)">‹</button>
      <strong aria-live="polite">{{ caption }}</strong>
      <button type="button" :aria-label="nextLabel" @click="move(1)">›</button>
      <label>{{ t('Datum anzeigen') }}<input v-model="browsing" type="date" /></label>
    </div>
    <p v-if="busy" role="status">{{ t('Auslastung wird geladen …') }}</p>
    <p v-if="error" role="alert" class="wm-error">{{ error }} <NcButton @click="load">{{ t('Auslastung aktualisieren') }}</NcButton></p>
    <p v-if="multiday">{{ t('Bei einer Tagesaufteilung bitte die zugehörigen Planungstage prüfen und gemeinsam ändern.') }}</p>
    <BookCalendar v-if="book?.days?.length" ref="grid" picking :mode="mode" :days="book.days" :appointments="book.items.filter(a => a.status !== 'cancelled')" :orders="reception ? [] : book.orders ?? []" :vehicles="vehicles" :selected-day="day" :selected-time="time" :editing-id="appointmentId" :locked="multiday" :available-day="fits" @appointment="emit('edit', $event)" @day="chooseDate" @slot="chooseSlot" @inspect="inspectDay" />
    <div v-if="activeDay" class="wm-intake-agenda">
      <h4>{{ label(activeDay.date) }}</h4>
      <DayCapacitySummary :day="activeDay" />
      <p v-if="activeDay.overbooked" class="wm-error">{{ t('Bereits überbucht') }}</p>
      <p v-else-if="!activeDay.closed && minutes && !fits(activeDay)">{{ t('Für diese Arbeiten nicht genügend Tageskapazität. Anderen Tag oder Mehrtagesplanung wählen.') }}</p>
      <NcButton v-if="activeDay.date !== day" :disabled="multiday || activeDay.closed" @click="choose(activeDay)">{{ t('Diesen Tag wählen') }}</NcButton>
      <details v-if="entries(activeDay.date).length" :open="mode === 'day'">
        <summary>{{ t('Werkstatttermine') }} ({{ entries(activeDay.date).length }})</summary>
        <ul class="wm-calendar-entries"><li v-for="a in entries(activeDay.date)" :key="a.id"><button type="button" class="wm-agenda-entry" @click="grid?.showAppointment(a, activeDay.date)"><strong>{{ a.title }}</strong> · {{ t('Ankunft') }} {{ stamp(a.arrival) }}<span v-if="a.pickup"> · {{ t('Abholung') }} {{ stamp(a.pickup) }}</span><span v-if="a.status === 'draft'"> · {{ t('Entwurf – ohne Reservierung') }}</span><span v-if="a.id === appointmentId"> · {{ t('Dieser Termin') }}</span></button></li></ul>
      </details>
      <p v-else>{{ t('Keine Werkstatttermine eingetragen.') }}</p>
    </div>
  </section>
</template>
