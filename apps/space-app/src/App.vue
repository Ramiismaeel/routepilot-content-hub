<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { healthResponseSchema, type Health } from '@routepilot/shared'

// M0 placeholder: proves the SPA -> /api -> Fastify path and the shared contract.
// The real dashboard arrives in M8.
const health = ref<Health | null>(null)
const failed = ref(false)

onMounted(async () => {
  try {
    const res = await fetch('/api/health')
    health.value = healthResponseSchema.parse(await res.json()).data
  } catch {
    failed.value = true
  }
})
</script>

<template>
  <main>
    <h1>RoutePilot Editorial Health</h1>
    <p v-if="health">API status: {{ health.status }} (v{{ health.version }})</p>
    <p v-else-if="failed">API unreachable. Is <code>pnpm dev:api</code> running?</p>
    <p v-else>Checking API…</p>
  </main>
</template>
