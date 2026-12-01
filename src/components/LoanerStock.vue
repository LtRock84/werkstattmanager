<script setup lang="ts">
import { onMounted, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { get, post, message } from '../api'
import { t } from '../format'
const count = ref<number | ''>(''), previous = ref<number | null>(null)
const busy = ref(false), error = ref(''), notice = ref('')
async function request(save = false) {
  busy.value = true; error.value = ''; notice.value = ''
  try {
    const data = save
      ? await post<{ count: number }>('/api/v1/capacity', { data: { loaner_count: count.value, previous_count: previous.value } })
      : await get<{ count: number }>('/api/v1/loaners')
    count.value = previous.value = data.count
    if (save) notice.value = t('Ersatzwagenbestand gespeichert.')
  } catch (e) { error.value = message(e) } finally { busy.value = false }
}
onMounted(() => request())
</script>
<template>
  <form class="wm-form wm-card" @submit.prevent="request(true)">
    <h2>{{ t('Ersatzwagenbestand') }}</h2>
    <label>{{ t('Verfügbare Ersatzwagen') }}<input v-model.number="count" required type="number" min="0" max="10000" step="1" :disabled="busy || previous === null" @input="notice = ''" /></label>
    <p>{{ t('Diese Anzahl bestimmt, wie viele Kunden gleichzeitig einen Ersatzwagen buchen können.') }}</p>
    <div class="wm-actions"><NcButton type="submit" variant="primary" :disabled="busy || previous === null || previous === count">{{ t('Bestand speichern') }}</NcButton><NcButton v-if="error" :disabled="busy" @click="request()">{{ t('Neu laden') }}</NcButton></div>
    <p v-if="error" class="wm-error" role="alert">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p>
  </form>
</template>
