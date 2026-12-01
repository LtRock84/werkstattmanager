<script setup lang="ts">
import { computed } from 'vue'
import { deadlineStatus, statusText } from '../format'
import type { Deadline, Vehicle } from '../types'

const props = defineProps<{ deadline: Deadline; vehicle?: Vehicle }>()
const status = computed(() => deadlineStatus(props.deadline, props.vehicle))
</script>

<template>
  <span class="wm-badge" :data-status="status">{{ statusText(status) }}</span>
</template>
