<script setup lang="ts">
import NcButton from '@nextcloud/vue/components/NcButton'
import Modal from './Modal.vue'
import { t, stamp, vehicleLabel, appointmentStageText } from '../format'
import { appointmentMinutesOn } from '../planning'
import type { Appointment, Vehicle } from '../types'

defineProps<{ appointment: Appointment; day: string; vehicle?: Vehicle }>()
defineEmits<{ close: []; edit: [] }>()
</script>
<template>
  <Modal :title="appointment.title" @close="$emit('close')">
    <dl class="wm-intake-summary">
      <dt v-if="vehicle">{{ t('Fahrzeug') }}</dt><dd v-if="vehicle">{{ vehicleLabel(vehicle) }}</dd>
      <dt>{{ t('Ankunft') }}</dt><dd>{{ stamp(appointment.arrival) }}</dd>
      <dt v-if="appointment.work_start">{{ t('Arbeitsbeginn') }}</dt><dd v-if="appointment.work_start">{{ stamp(appointment.work_start) }}</dd>
      <dt v-if="appointment.pickup">{{ t('Abholung') }}</dt><dd v-if="appointment.pickup">{{ stamp(appointment.pickup) }}</dd>
      <dt>{{ t('Stand') }}</dt><dd>{{ appointment.status === 'draft' ? t('Entwurf') : appointment.status === 'cancelled' ? t('Abgesagt') : appointmentStageText(appointment.stage) }}</dd>
      <dt v-if="appointment.minutes">{{ t('Arbeitsdauer') }}</dt><dd v-if="appointment.minutes">{{ appointment.minutes }} min<template v-if="appointment.allocations.length > 1"> · {{ t('An diesem Tag') }} {{ appointmentMinutesOn(appointment, day) }} min</template></dd>
      <dt>{{ t('Ersatzwagen') }}</dt><dd>{{ appointment.loaner_requested ? t('Gewünscht') : t('Keiner gewünscht') }}</dd>
      <dt v-if="appointment.customer_email">{{ t('E-Mail') }}</dt><dd v-if="appointment.customer_email">{{ appointment.customer_email }}</dd>
      <dt v-if="appointment.service_lines?.length">{{ t('Arbeiten') }}</dt><dd v-if="appointment.service_lines?.length">{{ appointment.service_lines.map(l => l.title).join(', ') }}</dd>
      <dt v-if="appointment.note">{{ t('Notiz') }}</dt><dd v-if="appointment.note">{{ appointment.note }}</dd>
      <dt v-if="appointment.checklist?.callback_note">{{ t('Rückfrage') }}</dt><dd v-if="appointment.checklist?.callback_note">{{ appointment.checklist.callback_note }}</dd>
    </dl>
    <div class="wm-actions">
      <NcButton v-if="appointment.status !== 'cancelled'" type="button" variant="primary" @click="$emit('edit')"><span aria-hidden="true">✎</span> {{ t('Bearbeiten') }}</NcButton>
      <slot />
    </div>
  </Modal>
</template>
