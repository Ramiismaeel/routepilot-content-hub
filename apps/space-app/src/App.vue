<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  sessionResponseSchema,
  type SessionInfo,
} from '@routepilot/shared'
import {
  afterUnauthenticated,
  authErrorMessage,
  firstStep,
  LOGIN_ATTEMPT_KEY,
  LOGIN_URL,
  STORYBLOK_APP_REDIRECT,
} from './auth/boot'

// M6: sign-in only. The dashboard arrives in M8.
type View =
  | { kind: 'loading' }
  | { kind: 'signed-in'; session: SessionInfo }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string }

const view = ref<View>({ kind: 'loading' })

function startLogin() {
  sessionStorage.setItem(LOGIN_ATTEMPT_KEY, String(Date.now()))
  window.location.assign(LOGIN_URL)
}

async function checkSession() {
  const res = await fetch('/api/session')
  if (res.ok) {
    sessionStorage.removeItem(LOGIN_ATTEMPT_KEY)
    view.value = { kind: 'signed-in', session: sessionResponseSchema.parse(await res.json()).data }
    return
  }
  if (res.status !== 401) throw new Error(`GET /api/session answered ${res.status}`)

  const lastAttempt = Number(sessionStorage.getItem(LOGIN_ATTEMPT_KEY)) || null
  if (afterUnauthenticated(lastAttempt, Date.now()).kind === 'start-login') return startLogin()
  view.value = {
    kind: 'error',
    message:
      'Your browser did not keep the sign-in cookie. Allow third-party cookies for this app, or use a Chromium-based browser.',
  }
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST', headers: { [CSRF_HEADER]: CSRF_HEADER_VALUE } })
  view.value = { kind: 'signed-out' }
}

onMounted(async () => {
  const step = firstStep({
    isTopLevel: window.top === window.self,
    isDev: import.meta.env.DEV,
    search: window.location.search,
  })
  if (step.kind === 'redirect-to-storyblok') return window.location.assign(STORYBLOK_APP_REDIRECT)
  if (step.kind === 'auth-error') {
    view.value = { kind: 'error', message: authErrorMessage(step.reason) }
    return
  }
  try {
    await checkSession()
  } catch {
    view.value = { kind: 'error', message: 'The API is unreachable. Please try again.' }
  }
})
</script>

<template>
  <main>
    <h1>RoutePilot Editorial Health</h1>
    <p v-if="view.kind === 'loading'">Signing in…</p>
    <template v-else-if="view.kind === 'signed-in'">
      <p>
        Signed in as {{ view.session.user.name }} in space {{ view.session.space.name }} ({{
          view.session.roles.join(', ') || 'no role'
        }}).
      </p>
      <button type="button" @click="logout">Sign out</button>
    </template>
    <template v-else>
      <p role="alert">
        {{ view.kind === 'error' ? view.message : 'You are signed out.' }}
      </p>
      <button type="button" @click="startLogin">Sign in with Storyblok</button>
    </template>
  </main>
</template>
