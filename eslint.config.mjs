import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  rules: {
    'vue/no-v-html': 'error', // supplier text is never rendered as HTML
    '@typescript-eslint/no-explicit-any': 'off',
  },
})
