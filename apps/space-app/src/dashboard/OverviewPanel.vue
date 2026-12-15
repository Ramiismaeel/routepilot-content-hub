<script setup lang="ts">
import { computed } from 'vue'
import type { ContentAudit } from '@routepilot/shared'
import StatCard from '../components/StatCard.vue'
import { RULES } from './labels'
import { localeRows, ruleGroups } from './overview'

const props = defineProps<{ audit: ContentAudit }>()

const groups = computed(() => ruleGroups(props.audit.summary))
const locales = computed(() => localeRows(props.audit))
const byStatus = computed(() => props.audit.summary.byStatus)
</script>

<template>
  <section aria-labelledby="overview-title" class="space-y-4">
    <h2 id="overview-title" class="sr-only">Overview</h2>

    <p
      v-if="audit.scope.truncated"
      class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
    >
      Only the first {{ audit.scope.audited }} of {{ audit.scope.storiesInSpace }} stories were
      audited. All numbers below cover those stories.
    </p>

    <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        label="Stories audited"
        :value="audit.summary.totalStories"
        :hint="`${audit.scope.storiesInSpace} in the space, folders excluded`"
      />
      <StatCard
        label="Incomplete"
        :value="byStatus.incomplete ?? 0"
        hint="At least one error"
        tone="red"
      />
      <StatCard
        label="Needs attention"
        :value="byStatus['needs-attention'] ?? 0"
        hint="Warnings only"
        tone="amber"
      />
      <StatCard label="OK" :value="byStatus.ok ?? 0" hint="No issues" tone="green" />
    </dl>

    <div class="grid gap-3 lg:grid-cols-4">
      <section
        v-for="group in groups"
        :key="group.id"
        :aria-labelledby="`group-${group.id}`"
        class="rounded-lg border border-slate-200 bg-white p-4"
      >
        <h3 :id="`group-${group.id}`" class="text-sm font-semibold text-slate-900">
          {{ group.title }}
        </h3>
        <ul class="mt-2 space-y-1.5 text-sm">
          <li
            v-for="row in group.rows"
            :key="row.rule"
            class="flex items-baseline justify-between gap-2"
            :title="RULES[row.rule].hint"
          >
            <span :class="row.stories ? 'text-slate-800' : 'text-slate-400'">{{ row.label }}</span>
            <span class="whitespace-nowrap tabular-nums text-slate-600">
              <template v-if="row.stories">
                <strong class="text-slate-900">{{ row.stories }}</strong>
                {{ row.stories === 1 ? 'story' : 'stories' }}
                <span v-if="row.issues !== row.stories" class="text-slate-400">
                  ({{ row.issues }})</span
                >
              </template>
              <template v-else>none</template>
            </span>
          </li>
        </ul>
      </section>

      <section
        aria-labelledby="group-locales"
        class="rounded-lg border border-slate-200 bg-white p-4"
      >
        <h3 id="group-locales" class="text-sm font-semibold text-slate-900">Issues per language</h3>
        <ul class="mt-2 space-y-1.5 text-sm">
          <li
            v-for="row in locales"
            :key="row.code"
            class="flex items-baseline justify-between gap-2"
          >
            <span>{{ row.label }}</span>
            <strong class="tabular-nums text-slate-900">{{ row.issues }}</strong>
          </li>
        </ul>
        <p class="mt-3 text-xs text-slate-500">
          Issues that apply to every language count once per language.
        </p>
      </section>
    </div>
  </section>
</template>
