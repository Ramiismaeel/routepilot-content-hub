<script setup lang="ts">
import { useId } from 'vue'
import type { StoryStatusDto } from '@routepilot/shared'
import { STATUSES, STATUS_ORDER, localeLabel } from './labels'

defineProps<{ locales: readonly string[] }>()

const search = defineModel<string>('search', { required: true })
const locale = defineModel<string>('locale', { required: true })
const status = defineModel<StoryStatusDto | ''>('status', { required: true })

// Explicit label/for pairs: a <label> wrapping a <select> would make the
// options part of the field's accessible name.
const ids = { search: useId(), locale: useId(), status: useId() }
</script>

<template>
  <form
    role="search"
    aria-label="Filter stories"
    class="flex flex-wrap items-end gap-3"
    @submit.prevent
  >
    <div class="flex min-w-56 flex-1 flex-col gap-1 text-sm">
      <label :for="ids.search" class="font-medium text-slate-700">Search</label>
      <input
        :id="ids.search"
        v-model="search"
        type="search"
        maxlength="100"
        placeholder="Name or slug"
        class="rounded-md border border-slate-300 bg-white px-3 py-1.5"
      />
    </div>
    <div class="flex flex-col gap-1 text-sm">
      <label :for="ids.locale" class="font-medium text-slate-700">Language</label>
      <select
        :id="ids.locale"
        v-model="locale"
        class="rounded-md border border-slate-300 bg-white px-3 py-1.5"
      >
        <option value="">All languages</option>
        <option v-for="code in locales" :key="code" :value="code">{{ localeLabel(code) }}</option>
      </select>
    </div>
    <div class="flex flex-col gap-1 text-sm">
      <label :for="ids.status" class="font-medium text-slate-700">Status</label>
      <select
        :id="ids.status"
        v-model="status"
        class="rounded-md border border-slate-300 bg-white px-3 py-1.5"
      >
        <option value="">All statuses</option>
        <option v-for="value in STATUS_ORDER" :key="value" :value="value">
          {{ STATUSES[value].label }}
        </option>
      </select>
    </div>
  </form>
</template>
