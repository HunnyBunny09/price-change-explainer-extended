<script setup lang="ts">
import { loginSchema } from '#shared/schemas'
const { fetch: refresh } = useUserSession()
const form = reactive({ email: '', password: '' })
const error = ref(''); const busy = ref(false)
async function submit() {
  error.value = ''
  const v = loginSchema.safeParse(form)
  if (!v.success) { error.value = v.error.issues[0]!.message; return }
  busy.value = true
  try {
    const r: any = await $fetch('/api/auth/login', { method: 'POST', body: form })
    await refresh()
    await navigateTo(roleHome[r.user.role] || '/')
  }
  catch (e) { error.value = errorText(e) }
  finally { busy.value = false; form.password = '' }
}
</script>

<template>
  <section class="card" style="max-width:26rem;margin:2rem auto" aria-labelledby="t">
    <h2 id="t">Sign in</h2>
    <form novalidate @submit.prevent="submit">
      <label for="email">Email</label>
      <input id="email" v-model="form.email" type="email" autocomplete="username" required>
      <label for="pw">Password</label>
      <input id="pw" v-model="form.password" type="password" autocomplete="current-password" required>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button type="submit" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
    </form>
    <p class="hint">Accounts are created by the administrator. After 5 wrong passwords an account is locked for 15 minutes.</p>
  </section>
</template>
