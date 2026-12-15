<script setup lang="ts">
import { computed } from 'vue'
import { describeError } from '../api/describe-error'

const props = defineProps<{ error: unknown }>()
defineEmits<{ retry: [] }>()

const description = computed(() => describeError(props.error))
</script>

<template>
  <div role="alert" class="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
    <p class="font-semibold">{{ description.title }}</p>
    <p class="mt-1">{{ description.detail }}</p>
    <p v-if="description.requestId" class="mt-2 text-xs text-red-700">
      Request id: <code>{{ description.requestId }}</code>
    </p>
    <button
      v-if="description.retryable"
      type="button"
      class="mt-3 rounded-md bg-white px-3 py-1.5 font-medium text-red-900 ring-1 ring-red-300 hover:bg-red-100"
      @click="$emit('retry')"
    >
      Try again
    </button>
  </div>
</template>
