<script setup lang="ts">
import { ROLES, newUserSchema } from '#shared/schemas'

const { data: users, refresh } = await useFetch<any[]>('/api/admin/users')
const { data: vendors } = await useFetch<any[]>('/api/admin/vendors')
const { data: auditRows, refresh: refreshAudit } = await useFetch<any[]>('/api/admin/audit', { query: { limit: 50 } })
const form = reactive({ email: '', name: '', role: 'supplier', vendorId: '', password: '' })
const errors = ref<Record<string, string>>({}); const msg = ref<any>(null)
const importing = ref(false); const importResult = ref<any>(null)

async function create() {
  msg.value = null; errors.value = {}
  const v = newUserSchema.safeParse(form)
  if (!v.success) { for (const i of v.error.issues) errors.value[String(i.path[0])] = i.message; return }
  try {
    await $fetch('/api/admin/users', { method: 'POST', body: form })
    msg.value = { kind: 'good', text: `Account created for ${form.email}. Give them the password through a separate channel.` }
    Object.assign(form, { email: '', name: '', password: '', vendorId: '' })
    await refresh(); await refreshAudit()
  }
  catch (e) { errors.value = fieldErrors(e); msg.value = { kind: 'bad', text: errorText(e) } }
}
async function patch(u: any, body: any) {
  try { await $fetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body }); await refresh(); await refreshAudit() }
  catch (e) { msg.value = { kind: 'bad', text: errorText(e) } }
}
async function runImport() {
  importing.value = true; importResult.value = null
  try { importResult.value = await $fetch('/api/admin/import', { method: 'POST' }); await refreshAudit() }
  catch (e) { importResult.value = { error: errorText(e) } }
  finally { importing.value = false }
}
</script>

<template>
  <div>
    <section class="card" aria-labelledby="u">
      <h2 id="u">Accounts</h2>
      <div class="tablewrap">
        <table>
          <thead><tr><th scope="col">Email</th><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Supplier</th><th scope="col">State</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            <tr v-for="u in users" :key="u.id">
              <td>{{ u.email }}</td><td>{{ u.name }}</td><td>{{ u.role }}</td><td>{{ u.vendor_name || '' }}</td>
              <td>{{ u.active ? 'active' : 'disabled' }}<span v-if="u.locked_until" class="up"> (locked)</span></td>
              <td>
                <button v-if="u.active" class="danger" style="margin:0" @click="patch(u, { active: false })">Disable</button>
                <button v-else class="ghost" style="margin:0" @click="patch(u, { active: true })">Enable</button>
                <button v-if="u.locked_until" class="ghost" style="margin:0 0 0 .3rem" @click="patch(u, { unlock: true })">Unlock</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card" aria-labelledby="n">
      <h2 id="n">Create an account</h2>
      <form novalidate @submit.prevent="create">
        <div class="grid">
          <div><label for="e">Email</label><input id="e" v-model="form.email" type="email" autocomplete="off">
            <p v-if="errors.email" class="err">{{ errors.email }}</p></div>
          <div><label for="nm">Name</label><input id="nm" v-model="form.name"><p v-if="errors.name" class="err">{{ errors.name }}</p></div>
          <div><label for="r">Role</label><select id="r" v-model="form.role"><option v-for="r in ROLES" :key="r">{{ r }}</option></select></div>
          <div v-if="form.role === 'supplier'"><label for="v">Supplier (from SAP)</label>
            <select id="v" v-model="form.vendorId"><option value="" disabled>Choose…</option>
              <option v-for="v in vendors?.filter(x => x.in_sap)" :key="v.id" :value="v.id">{{ v.name }} ({{ v.id }})</option></select>
            <p v-if="errors.vendorId" class="err">{{ errors.vendorId }}</p></div>
          <div><label for="pw">Initial password</label><input id="pw" v-model="form.password" type="password" autocomplete="new-password">
            <p class="hint">At least 12 characters, letters and numbers.</p><p v-if="errors.password" class="err">{{ errors.password }}</p></div>
        </div>
        <p v-if="msg" :class="['banner', msg.kind]" role="status">{{ msg.text }}</p>
        <button type="submit">Create account</button>
      </form>
    </section>

    <section class="card" aria-labelledby="imp">
      <h2 id="imp">Legacy data (read only)</h2>
      <p class="hint">Reads the SAP export files and last year's BOM sheets again. Never writes to SAP or its files; users, submissions and the audit trail are kept.</p>
      <button :disabled="importing" @click="runImport">{{ importing ? 'Importing…' : 'Run the import again' }}</button>
      <div v-if="importResult" class="banner" :class="importResult.error ? 'bad' : 'good'" role="status">
        <template v-if="importResult.error">{{ importResult.error }}</template>
        <template v-else>Import #{{ importResult.runId }}: {{ importResult.counts.products }} products, {{ importResult.counts.vendors }} suppliers,
          {{ importResult.counts.sapPrices }} SAP prices. Flagged (not dropped): {{ importResult.flags.length }}
          <ul v-if="importResult.flags.length"><li v-for="(f, i) in importResult.flags" :key="i">{{ f.kind }}: {{ f.detail }}</li></ul></template>
      </div>
    </section>

    <section class="card" aria-labelledby="au">
      <h2 id="au">Audit trail (latest 50, cannot be changed)</h2>
      <div class="tablewrap"><table>
        <thead><tr><th scope="col">When (UTC)</th><th scope="col">Who</th><th scope="col">What</th><th scope="col">Record</th><th scope="col">Old → new</th><th scope="col">Reason</th></tr></thead>
        <tbody><tr v-for="a in auditRows" :key="a.id">
          <td class="small">{{ a.at.slice(0, 19).replace('T', ' ') }}</td><td>{{ a.user_email }}</td><td>{{ a.action }}</td>
          <td class="small">{{ a.entity }} {{ a.entity_id }}</td>
          <td class="small">{{ a.old_value }} → {{ a.new_value }}</td><td>{{ a.reason }}</td></tr></tbody>
      </table></div>
    </section>
  </div>
</template>
