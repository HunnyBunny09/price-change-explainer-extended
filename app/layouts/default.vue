<script setup lang="ts">
const { loggedIn, user, clear } = useUserSession()
const links = computed(() => {
  const r = (user.value as any)?.role
  return [
    r === 'supplier' && { to: '/supplier', label: 'My prices' },
    r === 'item_manager' && { to: '/manager', label: 'Approval queue' },
    (r === 'procurement' || r === 'item_manager') && { to: '/procurement', label: 'Product cost' },
    r === 'admin' && { to: '/admin', label: 'Administration' },
  ].filter(Boolean) as { to: string, label: string }[]
})
async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <div>
    <a class="skip" href="#main">Skip to content</a>
    <header class="top">
      <h1>Randicor supplier price portal</h1>
      <nav v-if="loggedIn" aria-label="Main">
        <ul>
          <li v-for="l in links" :key="l.to"><NuxtLink :to="l.to">{{ l.label }}</NuxtLink></li>
          <li><span class="muted small">{{ (user as any)?.email }}</span></li>
          <li><button class="ghost" style="margin:0;padding:.2rem .6rem" @click="logout">Sign out</button></li>
        </ul>
      </nav>
    </header>
    <main id="main"><slot /></main>
  </div>
</template>
