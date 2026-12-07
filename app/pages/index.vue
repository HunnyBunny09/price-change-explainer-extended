<script setup lang="ts">
const { user } = useUserSession()
await navigateTo(roleHome[(user.value as any)?.role] || '/login', { replace: true })
</script>
<template><p>Loading…</p></template>
