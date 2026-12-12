// @ts-check
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import pluginVue from 'eslint-plugin-vue'
import prettier from 'eslint-config-prettier'
import globals from 'globals'

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.nuxt/**',
      '**/.output/**',
      '**/coverage/**',
      '**/.vercel/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser },
    },
  },
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      // TypeScript already reports undefined identifiers, and Nuxt auto-imports
      // (useHead, defineNuxtConfig, ...) would otherwise be flagged.
      'no-undef': 'off',
      '@typescript-eslint/consistent-type-imports': 'error',
      // Nuxt and Storyblok use single-word root components (app.vue, page.vue).
      'vue/multi-word-component-names': 'off',
    },
  },
  prettier,
)
