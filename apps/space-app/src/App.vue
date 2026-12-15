<script setup lang="ts">
import { onMounted } from 'vue'
import { useSession } from './auth/useSession'
import DashboardView from './dashboard/DashboardView.vue'

// App shell: sign-in state (M6) around the read-only dashboard (M8).
const { view, boot, startLogin, logout, handleUnauthenticated } = useSession()

onMounted(boot)
</script>

<template>
  <div class="min-h-screen">
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <h1 class="text-lg font-semibold text-brand-900">RoutePilot Editorial Health</h1>
          <p v-if="view.kind === 'signed-in'" class="text-sm text-slate-600">
            {{ view.session.space.name }} · signed in as {{ view.session.user.name }}
          </p>
        </div>
        <button
          v-if="view.kind === 'signed-in'"
          type="button"
          class="rounded-md px-3 py-1.5 text-sm ring-1 ring-slate-300 hover:bg-slate-100"
          @click="logout"
        >
          Sign out
        </button>
      </div>
    </header>

    <main class="mx-auto max-w-7xl px-4 py-6">
      <p v-if="view.kind === 'loading'" aria-live="polite">Signing in…</p>
      <DashboardView
        v-else-if="view.kind === 'signed-in'"
        @unauthenticated="handleUnauthenticated"
      />
      <div v-else class="max-w-lg space-y-3 rounded-lg bg-white p-6">
        <p role="alert">{{ view.kind === 'error' ? view.message : 'You are signed out.' }}</p>
        <button
          type="button"
          class="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          @click="startLogin"
        >
          Sign in with Storyblok
        </button>
      </div>
    </main>
  </div>
</template>
