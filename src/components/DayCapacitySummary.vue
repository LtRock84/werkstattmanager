<script setup lang="ts">
import { t } from '../format'
import type { CapacityDay } from '../types'
defineProps<{ day: CapacityDay }>()
function hours(minutes: number) { return (minutes / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 }) }
</script>
<template>
  <p><strong>{{ day.closed ? t('Geschlossen') : t('{free} von {total} Stunden frei', { free: hours(day.free), total: hours(day.minutes) }) }}</strong> · {{ t('Auslastung: {percent} %', { percent: day.percent }) }} · {{ t('{count} Fahrzeuge', { count: day.vehicle_count }) }}{{ day.max_vehicles ? ' / ' + day.max_vehicles : '' }}</p>
</template>
