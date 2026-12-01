<script setup lang="ts">
import { ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { message, post } from '../api'
import { t } from '../format'

interface Report {
  rows: number
  customers_new: number
  customers_existing: number
  customers_blocked: number
  vehicles_new: number
  vehicles_existing: number
  vehicles_blocked: number
  issues: { code: string; lines: number[] }[]
  confirmation?: string
}
const labels: Record<string, string> = {
  customer_details_conflict: t('Abweichende Angaben zur gleichen Kundennummer'),
  customer_number_invalid: t('Ungültige Kundennummer'),
  customer_invalid: t('Kundendaten fehlen oder sind ungültig'),
  customer_email_invalid: t('Ungültige E-Mail-Adresse wird ausgelassen'),
  customer_possible_match: t('Mögliche Dublette im Kundenbestand'),
  customer_number_conflict: t('Kundennummer im Bestand abweichend oder archiviert'),
  customer_number_missing: t('Kundennummer fehlt'),
  vehicle_customer_missing: t('Keine eindeutige Kundenakte zum Fahrzeug'),
  vehicle_plate_missing: t('Kennzeichen fehlt'),
  vehicle_duplicate_source: t('Kennzeichen oder FIN mehrfach in der Datei'),
  vehicle_existing_conflict: t('Abweichender Treffer im Fahrzeugbestand'),
  vehicle_invalid: t('Fahrzeugdaten ungültig'),
}
const emit = defineEmits<{ imported: [] }>()
const file = ref<File | null>(null)
const report = ref<Report | null>(null)
const busy = ref(false)
const imported = ref(false)
const error = ref('')
function choose(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
  report.value = null
  imported.value = false
  error.value = ''
}
async function run(apply = false) {
  if (!file.value || busy.value || (apply && !report.value?.confirmation)) return
  const body = new FormData()
  body.append('file', file.value)
  if (apply && report.value?.confirmation) body.append('confirmation', report.value.confirmation)
  busy.value = true
  error.value = ''
  report.value = null
  imported.value = false
  try {
    report.value = await post<Report>('/api/v1/stakis-import', body)
    imported.value = apply
    if (apply) emit('imported')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <details class="wm-card">
    <summary>{{ t('STAKIS PROFI importieren') }}</summary>
    <div class="wm-form">
      <label>{{ t('STAKIS-CSV-Datei') }}<input type="file" accept=".csv,text/csv" :disabled="busy" @change="choose" /></label>
      <p>{{ t('Die Vorschau gleicht die Datei mit dem Bestand ab. Bei der Übernahme werden ausschließlich eindeutige neue Kunden und Fahrzeuge angelegt.') }}</p>
      <div class="wm-actions">
        <NcButton :disabled="!file || busy" @click="run()">{{ t('Vorschau erstellen') }}</NcButton>
        <NcButton v-if="report?.confirmation && (report.customers_new || report.vehicles_new)" variant="primary" :disabled="busy" @click="run(true)">{{ t('Geprüfte Einträge importieren') }}</NcButton>
      </div>
      <p v-if="busy" role="status">{{ t('STAKIS-Datei wird verarbeitet …') }}</p>
      <p v-if="error" role="alert" class="wm-error">{{ error }}</p>
      <div v-if="report" aria-live="polite">
        <h3>{{ imported ? t('Import abgeschlossen') : t('Importvorschau') }}</h3>
        <p>{{ t('Zeilen in der Datei: {count}', { count: report.rows }) }}</p>
        <ul>
          <li>{{ t('Kunden: {added} neu, {existing} vorhanden, {blocked} zur Prüfung', { added: report.customers_new, existing: report.customers_existing, blocked: report.customers_blocked }) }}</li>
          <li>{{ t('Fahrzeuge: {added} neu, {existing} vorhanden, {blocked} zur Prüfung', { added: report.vehicles_new, existing: report.vehicles_existing, blocked: report.vehicles_blocked }) }}</li>
        </ul>
        <details v-if="report.issues.length">
          <summary>{{ t('Prüfhinweise und CSV-Zeilennummern') }}</summary>
          <ul>
            <li v-for="(issue, index) in report.issues" :key="index">{{ labels[issue.code] ?? issue.code }} · {{ issue.lines.join(', ') }}</li>
          </ul>
        </details>
      </div>
    </div>
  </details>
</template>
