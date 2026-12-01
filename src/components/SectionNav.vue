<script setup lang="ts">
defineProps<{
  label: string
  options: readonly (readonly string[])[]
  modelValue: string
}>()
const emit = defineEmits<{ 'update:modelValue': [key: string] }>()

function navigate(event: KeyboardEvent) {
  const buttons = Array.from((event.currentTarget as HTMLElement).querySelectorAll('button'))
  const from = buttons.indexOf(event.target as HTMLButtonElement)
  if (from < 0 || event.altKey || event.ctrlKey || event.metaKey) return
  const destination: Record<string, number> = {
    ArrowRight: (from + 1) % buttons.length,
    ArrowLeft: (from + buttons.length - 1) % buttons.length,
    Home: 0,
    End: buttons.length - 1,
  }
  const index = destination[event.key]
  if (index === undefined) return
  event.preventDefault()
  buttons[index].focus()
  buttons[index].click()
}
</script>

<template>
  <nav class="wm-section-nav wm-no-print" :aria-label="label" @keydown="navigate">
    <button
      v-for="[key, title] in options"
      :key="key"
      type="button"
      :aria-pressed="modelValue === key"
      @click="modelValue !== key && emit('update:modelValue', key)"
    >
{{ title }}
</button>
  </nav>
</template>
