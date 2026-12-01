<script setup lang="ts">
import { ref, watch } from 'vue'
import { get, message } from '../api'
import { t } from '../format'
import { berlinIso } from '../services'
const props = defineProps<{ arrival: string; pickup: string; id?: string; master: boolean; revision: number }>()
const emit = defineEmits<{ acknowledge: [value: { occupied: number; count: number } | null] }>()
const stock = ref<{ occupied: number; count: number } | null>(null), error = ref('')
watch(() => [props.arrival, props.pickup, props.id, props.revision], async (_, __, cleanup) => {
  let current = true
  cleanup(() => { current = false })
  stock.value = null; error.value = ''; emit('acknowledge', null)
  if (!props.arrival) return
  try {
    const query = new URLSearchParams({ arrival: berlinIso(props.arrival)! })
    if (props.pickup) query.set('pickup', berlinIso(props.pickup)!)
    if (props.id) query.set('id', props.id)
    const result = await get<{ occupied: number; count: number }>('/api/v1/loaner-availability?' + query)
    if (current) stock.value = result
  } catch (e) { if (current) error.value = message(e) }
}, { immediate: true })
</script>
<template>
  <div class="wm-guide" role="status">
    <p v-if="!pickup">{{ t('Ohne Abholzeit gilt die Reservierung bis zum Ende des Ankunftstags.') }}</p>
    <p v-if="error" class="wm-error">{{ error }}</p>
    <p v-else-if="stock"><strong v-if="stock.occupied >= stock.count" class="wm-error">{{ t('Kein Ersatzwagen frei.') }} </strong><strong v-else>{{ t('Ersatzwagen verfügbar.') }} </strong>{{ t('Gleichzeitig belegt im gewählten Zeitraum') }}: {{ stock.occupied }} / {{ stock.count }}</p>
    <p v-else>{{ arrival ? t('Verfügbarkeit wird geprüft …') : t('Bitte zuerst die Ankunft eingeben.') }}</p>
    <label v-if="master && stock && stock.count > 0 && stock.occupied >= stock.count" class="wm-check"><input type="checkbox" @change="emit('acknowledge', ($event.target as HTMLInputElement).checked ? stock : null)" />{{ t('Trotz Belegung als Überbuchung bestätigen') }}</label>
  </div>
</template>
