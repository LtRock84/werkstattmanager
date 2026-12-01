<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../format'
import { money } from '../services'
const lease = ref<number | ''>(''), other = ref<number | ''>(0), days = ref<number | ''>('')
const customerPays = ref(true), distance = ref<number | ''>(''), consumption = ref<number | ''>(''), fuel = ref<number | ''>('')
const result = computed(() => {
  const values = [lease.value, other.value, days.value]
  if (!customerPays.value) values.push(distance.value, consumption.value, fuel.value)
  if (values.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0)) return null
  const n = Number(days.value)
  if (!Number.isInteger(n) || n < 1 || n > 31) return null
  const fixed = (Number(lease.value) + Number(other.value)) / n
  const running = customerPays.value ? 0 : Number(distance.value) * Number(consumption.value) * Number(fuel.value) / 100
  const cost = fixed + running
  const cents = (euros: number) => Math.ceil(Math.round(euros * 1000000) / 10000)
  return { day: cents(cost), week: cents(cost * 7) }
})
</script>
<template>
  <section class="wm-card wm-form">
    <h2>{{ t('Ersatzwagen kalkulieren') }}</h2>
    <p>{{ t('Wie hoch muss der Mietpreis sein, damit die Kosten gedeckt sind? Alle Beträge netto eingeben.') }}</p>
    <div class="wm-two">
      <label>{{ t('Leasingrate pro Monat (€)') }}<input v-model.number="lease" type="number" min="0" step="0.01" placeholder="400" /></label>
      <label>{{ t('Weitere Monatskosten (€)') }}<input v-model.number="other" type="number" min="0" step="0.01" /><small>{{ t('Zum Beispiel Versicherung, Wartung und Reifen.') }}</small></label>
      <label>{{ t('Erwartete Vermiettage pro Monat') }}<input v-model.number="days" type="number" min="1" max="31" step="1" placeholder="20" /></label>
    </div>
    <label class="wm-check"><input v-model="customerPays" type="checkbox" />{{ t('Kunde zahlt den Kraftstoff') }}</label>
    <div v-if="!customerPays" class="wm-two">
      <label>{{ t('Kilometer pro Vermiettag') }}<input v-model.number="distance" type="number" min="0" /></label>
      <label>{{ t('Verbrauch (l/100 km)') }}<input v-model.number="consumption" type="number" min="0" step="0.1" /></label>
      <label>{{ t('Kraftstoffpreis netto (€/l)') }}<input v-model.number="fuel" type="number" min="0" step="0.001" /></label>
    </div>
    <div class="wm-guide" role="status">
      <h3>{{ t('Kostendeckender Mietpreis') }}</h3>
      <p v-if="result"><strong>{{ money(result.day) }}</strong> {{ t('netto pro Tag') }} · <strong>{{ money(result.week) }}</strong> {{ t('netto für sieben Vermiettage') }}</p>
      <p v-else>{{ t('Bitte Kosten und 1 bis 31 Vermiettage eingeben. Übernimmt die Werkstatt den Kraftstoff, auch die Verbrauchsdaten ausfüllen.') }}</p>
    </div>
  </section>
</template>
