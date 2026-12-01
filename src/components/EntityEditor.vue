<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import Modal from './Modal.vue'
import { all, post, message } from '../api'
import { useDirtySnapshot, confirmDiscard } from '../dirty'
import { t, vehicleLabel } from '../format'
import type { Editable, Row, Customer, Vehicle } from '../types'
const props = defineProps<{ closeLabel?: string; kind: Editable; row?: Row; vehicleId?: string; customerId?: string }>()
const emit = defineEmits<{ close: []; saved: [Row] }>()
type FormValue = string | number | boolean | null
const form = ref<Record<string, FormValue>>({
  kind: 'customer',
  contact_type: props.row ? '' : 'private',
  driver_opt_in: null,
  customer_id: props.customerId ?? '',
  vehicle_class: 'car',
  position: 0,
  favorite: false,
  archived: false,
  deadline_emails: true,
  vehicle_id: props.vehicleId ?? '',
  warning_days: '30, 7',
})
const customers = ref<Customer[]>([]),
  vehicles = ref<Vehicle[]>([]),
  busy = ref(false),
  error = ref('')
const labels: Record<Editable, string> = {
  customers: t('Kunde'),
  vehicles: t('Fahrzeug'),
  employees: t('Mitarbeiter'),
  templates: t('Auftragsvorlage'),
  snippets: t('Textbaustein'),
  deadlines: t('Termin / Frist'),
}
interface Field {
  key: string
  label: string
  type?: string
  required?: boolean
  maxLength?: number
}
const fields = computed<Field[]>(
  () =>
    ({
      customers: [
        { key: 'name', label: t('Name / Firma'), required: true },
        { key: 'stakis_customer_number', label: t('STAKIS-Kundennummer'), maxLength: 64 },
        { key: 'contact', label: t('Ansprechpartner') },
        { key: 'email', label: t('E-Mail'), type: 'email' },
        { key: 'phone', label: t('Telefon') },
        { key: 'address', label: t('Anschrift'), type: 'textarea', maxLength: 1000 },
        { key: 'notes', label: t('Hinweise'), type: 'textarea' },
      ],
      vehicles: [
        { key: 'plate', label: t('Kennzeichen') },
        { key: 'number', label: t('Interne Fahrzeugnummer') },
        { key: 'vin', label: t('Fahrgestellnummer (FIN)') },
        { key: 'make', label: t('Hersteller') },
        { key: 'model', label: t('Modell') },
        { key: 'registration', label: t('Erstzulassung'), type: 'date' },
        { key: 'notes', label: t('Hinweise'), type: 'textarea' },
      ],
      employees: [{ key: 'name', label: t('Name'), required: true }],
      templates: [
        { key: 'title', label: t('Titel'), required: true },
        { key: 'description', label: t('Beschreibung'), type: 'textarea' },
        { key: 'steps', label: t('Arbeitsschritte – eine Zeile je Schritt'), type: 'textarea' },
        { key: 'minutes', label: t('Übliche Arbeitsdauer in Minuten'), type: 'number' },
        { key: 'position', label: t('Reihenfolge (kleine Zahlen zuerst)'), type: 'number' },
      ],
      snippets: [
        { key: 'title', label: t('Kurzbezeichnung'), required: true },
        { key: 'text', label: t('Text'), type: 'textarea', required: true },
        { key: 'position', label: t('Reihenfolge (kleine Zahlen zuerst)'), type: 'number' },
      ],
      deadlines: [
        { key: 'title', label: t('Bezeichnung'), required: true },
        { key: 'due_date', label: t('Fällig am'), type: 'date' },
        { key: 'last_completed_date', label: t('Zuletzt erledigt am'), type: 'date' },
        { key: 'due_km', label: t('Fällig bei Kilometerstand'), type: 'number' },
        { key: 'repeat_months', label: t('Wiederholung in Monaten'), type: 'number' },
        { key: 'repeat_km', label: t('Wiederholung nach Kilometern'), type: 'number' },
        { key: 'warning_days', label: t('Vorwarnung in Tagen, durch Komma getrennt') },
      ],
    })[props.kind],
)
const { dirty, reset } = useDirtySnapshot(() => ({ ...Object.fromEntries(fields.value.map(f => [f.key, form.value[f.key] ?? ''])), contactType: form.value.contact_type, driverOptIn: form.value.driver_opt_in, vehicleClass: form.value.vehicle_class, customer: form.value.customer_id, vehicle: form.value.vehicle_id, archived: form.value.archived, favorite: form.value.favorite, deadlineEmails: form.value.deadline_emails }))
const owner = computed(() => customers.value.find(c => c.id === form.value.customer_id))
const companyVehicle = computed(() => owner.value?.contact_type === 'company' || owner.value?.contact_type === 'own_company')
function changeOwner(id: string) {
  form.value.customer_id = id
  form.value.driver_opt_in = null
}
function close() { if (!busy.value && confirmDiscard(dirty.value)) emit('close') }
onMounted(async () => {
  if (props.row)
    for (const [k, v] of Object.entries(props.row)) {
      if (Array.isArray(v)) form.value[k] = v.join(k === 'warning_days' ? ', ' : '\n')
      else if (v === null || ['string', 'number', 'boolean'].includes(typeof v))
        form.value[k] = v as FormValue
    }
  if (props.row && props.kind === 'vehicles') form.value.driver_opt_in = (props.row as Vehicle).driver_opt_in ?? null
  if (props.row && props.kind === 'customers') form.value.deadline_emails = (props.row as Customer).deadline_emails === true
  reset()
  try {
    if (props.kind === 'vehicles') customers.value = await all('customers')
    if (props.kind === 'deadlines') vehicles.value = await all('vehicles')
  } catch (e) {
    error.value = message(e)
  }
})
function presetDeadline(months: number) {
  form.value.title = months === 24 ? 'HU / TÜV' : 'Inspektion'
  form.value.repeat_months = months
  form.value.due_date = ''
}
async function save() {
  busy.value = true
  error.value = ''
  try {
    if (props.kind === 'vehicles' && !form.value.customer_id && (!props.row || (props.row as Vehicle).customer_id)) {
      throw new Error(t('Bitte zuerst die Firma oder Privatperson auswählen.'))
    }
    const data: Record<string, unknown> = { ...form.value }
    if (props.kind === 'customers') {
      data.address = data.address ?? ''
      data.stakis_customer_number = data.stakis_customer_number ?? ''
    }
    if (props.kind === 'templates')
      data.steps = String(data.steps ?? '')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
    if (props.kind === 'deadlines')
      data.warning_days = String(data.warning_days ?? '30,7')
        .split(',')
        .map((x) => Number(x.trim()))
    const saved = await post<Row>(`/api/v1/records/${props.kind}`, { id: props.row?.id ?? null, data })
    reset()
    emit('saved', saved)
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <Modal :dirty="dirty" :locked="busy" :close-label="closeLabel" :title="labels[kind]" @close="!busy && emit('close')">
    <form class="wm-form" @submit.prevent="save">
      <p class="wm-muted">
        {{
          t(
            'Felder mit „Pflichtfeld“ bitte ausfüllen. Mit „Speichern“ übernehmen Sie Ihre Angaben; „Abbrechen“ schließt ohne Speichern.',
          )
        }}
      </p>
      <p v-if="kind === 'deadlines'" class="wm-guide">{{ t('Tragen Sie ein Datum, einen Kilometerstand oder beides ein. Die Frist ist fällig, sobald eine der Vorgaben erreicht ist. Wiederholung leer lassen für einen einmaligen Termin. „30, 7“ warnt 30 und 7 Tage vorher.') }}</p>
      <label v-if="kind === 'customers'">{{ t('Kontaktart') }}
        <select v-model="form.contact_type"><option v-if="row && !form.contact_type" :value="form.contact_type">{{ t('Noch nicht zugeordnet') }}</option><option value="private">{{ t('Privatperson') }}</option><option value="company">{{ t('Firma') }}</option><option value="own_company">{{ t('Eigene Firma') }}</option></select>
        <small v-if="form.contact_type === 'own_company'">{{ t('Neue Arbeiten für diese Firma zählen in der Auswertung als Eigenarbeit.') }}</small>
      </label>
      <template v-if="kind === 'vehicles'">
        <label>{{ t('Firma oder Privatperson') }}<select :value="form.customer_id" :required="!row || !!(row as Vehicle).customer_id" @change="changeOwner(($event.target as HTMLSelectElement).value)">
          <option value="">{{ t('Kontakt auswählen') }}</option>
          <option v-for="c in customers.filter(x => !x.archived || x.id === form.customer_id)" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select></label>
        <p v-if="companyVehicle">{{ t('Für dieses Firmenfahrzeug kann der Meister in der Fahrzeugakte einen Fahrer-QR-Code ausgeben.') }}</p>
        <label v-else-if="form.customer_id" class="wm-check"><input v-model="form.driver_opt_in" type="checkbox" />{{ t('Fahrer-QR-Code für dieses Fahrzeug freigeben') }}</label>
        <p v-else-if="row">{{ t('Dieses Bestandsfahrzeug kann einem bestehenden Firmen- oder Privatkontakt zugeordnet werden.') }}</p>
      </template>
      <label v-if="kind === 'deadlines'">{{ t('Fahrzeug (Pflichtfeld)')
        }}<select v-model="form.vehicle_id" required>
          <option value="">{{ t('Bitte auswählen') }}</option>
          <option v-for="v in vehicles.filter((x) => !x.archived)" :key="v.id" :value="v.id">
            {{ vehicleLabel(v) }}
          </option>
        </select></label>
      <div v-if="kind === 'deadlines'" class="wm-actions"><NcButton @click="presetDeadline(24)">{{ t('HU / TÜV – alle 24 Monate') }}</NcButton><NcButton @click="presetDeadline(12)">{{ t('Inspektion – alle 12 Monate') }}</NcButton></div>
      <p v-if="kind === 'deadlines'" class="wm-muted">{{ t('Bei letzter Erledigung und Wiederholung kann „Fällig am“ leer bleiben: Die nächste Fälligkeit wird daraus berechnet. Abweichende Fahrzeugintervalle bitte anpassen. Wiederkehrende Fristen entstehen nach bestätigter Erledigung erneut.') }}</p>
      <label v-if="kind === 'customers'" class="wm-check"><input v-model="form.deadline_emails" type="checkbox" />{{ t('Kunden automatisch per E-Mail an Fahrzeugfristen erinnern') }}</label>
      <p v-if="kind === 'customers'" class="wm-muted">{{ t('Erinnert an HU, Inspektion und weitere hinterlegte Fristen, um einen Termin zu vereinbaren. Eine gültige E-Mail und die gewünschte Kundenbenachrichtigung müssen vorliegen. Abwünsche hier sofort ausschalten; bereits versendete Nachrichten können nicht zurückgerufen werden.') }}</p>
      <label v-if="kind === 'vehicles'">{{ t('Fahrzeugklasse') }}<select v-model="form.vehicle_class"><option value="car">{{ t('PKW') }}</option><option value="van">{{ t('Leichter Transporter') }}</option></select></label>
<label v-for="field in fields" :key="field.key">{{ field.label }}{{ field.required ? ' · ' + t('Pflichtfeld') : ''
        }}<textarea
          v-if="field.type === 'textarea'"
          :value="String(form[field.key] ?? '')"
          rows="4"
          :required="field.required"
          :maxlength="field.maxLength ?? 10000"
          @input="form[field.key] = ($event.target as HTMLTextAreaElement).value"
        ></textarea><input
          v-else
          v-model="form[field.key]"
          :type="field.type ?? 'text'"
          :required="field.required"
          :min="field.type === 'number' ? 0 : undefined"
          :maxlength="field.maxLength ?? (field.type ? undefined : 255)"
      /></label>
      <label v-if="['templates', 'snippets'].includes(kind)" class="wm-check"><input v-model="form.favorite" type="checkbox" />{{ t('Als Favorit anzeigen') }}</label>
      <label v-if="row && kind !== 'deadlines'" class="wm-check"><input v-model="form.archived" type="checkbox" />{{
          t('Archivieren – aus der aktiven Auswahl ausblenden')
        }}</label>
      <p v-if="kind === 'vehicles'" class="wm-muted">
        {{ t('Kilometerstände werden in der Fahrzeugakte bestätigt und protokolliert.') }}
      </p>
      <p v-if="error" role="alert" class="wm-error">{{ error }}</p>
      <footer class="wm-actions">
        <NcButton :disabled="busy" @click="close">{{ t('Abbrechen') }}</NcButton><NcButton variant="primary" :disabled="busy" @click="save">{{ t('Speichern') }}</NcButton>
      </footer>
    </form>
  </Modal>
</template>
