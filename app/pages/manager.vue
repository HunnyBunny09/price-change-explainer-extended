<script setup lang="ts">
const { data: queue, refresh, pending: loading, error } = await useFetch<any[]>('/api/manager/queue')
const { data: decided, refresh: refreshDecided } = await useFetch<any[]>('/api/manager/decided')
const reasons = reactive<Record<number, string>>({})
const msgs = reactive<Record<number, any>>({})
const busy = ref<number | null>(null)
const exportMsg = ref('')

async function decideOne(s: any, decision: 'approved' | 'rejected') {
  msgs[s.id] = null
  const reason = (reasons[s.id] || '').trim()
  if (reason.length < 5) { msgs[s.id] = { kind: 'bad', text: 'Write a reason for your decision (at least 5 characters).' }; return }
  busy.value = s.id
  try {
    await $fetch(`/api/manager/submissions/${s.id}/decision`, { method: 'POST', body: { decision, reason } })
    await refresh(); await refreshDecided()
  }
  catch (e) { msgs[s.id] = { kind: 'bad', text: errorText(e) } }
  finally { busy.value = null }
}

async function exportCsv(onlyNew: boolean) {
  exportMsg.value = ''
  try {
    const csv = await $fetch<string>('/api/manager/export', { method: 'POST', body: { onlyNew }, responseType: 'text' })
    const n = csv.trim().split('\n').length - 1
    if (!n) { exportMsg.value = 'Nothing to export: no approved prices waiting for SAP.'; return }
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `SAP_PRICE_UPDATE_${new Date().toISOString().slice(0, 10)}.csv` })
    a.click(); URL.revokeObjectURL(url)
    exportMsg.value = `${n} approved price(s) exported. Enter them in SAP (ME12, condition PB00) with the valid-from date shown.`
    await refreshDecided()
  }
  catch (e) { exportMsg.value = errorText(e) }
}
const pct = (v: any) => (v == null ? 'new' : (Number(v) > 0 ? '+' : '') + Number(v).toFixed(2) + '%')
</script>

<template>
  <div>
    <section class="card" aria-labelledby="q">
      <h2 id="q">Approval queue</h2>
      <p class="hint">Check the supplier's reason before approving. Changes above the limit are flagged ⚑ and listed first. An approved price becomes the item's price on its effective date.</p>
      <p v-if="loading">Loading…</p>
      <p v-else-if="error" class="err" role="alert">The queue could not be loaded. Please reload the page.</p>
      <p v-else-if="!queue?.length" class="empty">No submissions are waiting. 🎉</p>
      <article v-for="s in queue" :key="s.id" class="card" :style="s.large_change ? 'border-color:#f0d38a;background:#fffdf5' : ''">
        <h3 style="margin:0 0 .3rem;font-size:1rem">
          #{{ s.id }} {{ s.vendor_name }}: {{ s.material }} {{ s.description }}
          <span v-if="s.large_change" class="badge s-pending">⚑ large change</span>
        </h3>
        <p style="margin:.2rem 0">
          <strong>{{ s.previous_price ?? '–' }} {{ s.previous_currency ?? '' }}<span v-if="s.previous_per">/{{ s.previous_per }}</span></strong>
          → <strong>{{ s.price }} {{ s.currency }}/{{ s.per }}</strong>
          (<span :class="Number(s.change_pct) > 0 ? 'up' : 'down'">{{ pct(s.change_pct) }}</span>, in MYR per unit),
          effective <strong>{{ s.effective_date }}</strong>
        </p>
        <p style="margin:.2rem 0">Supplier's reason: <q>{{ s.reason }}</q></p>
        <p class="hint">Submitted {{ s.submitted_at.slice(0, 16).replace('T', ' ') }} UTC by {{ s.submitted_by_email }}</p>
        <p v-for="w in s.warnings" :key="w" class="banner warn">{{ w }}</p>
        <details v-if="s.history.length"><summary>Earlier submissions for this item ({{ s.history.length }})</summary>
          <ul class="small"><li v-for="h in s.history" :key="h.id">#{{ h.id }} {{ h.price }} {{ h.currency }}/{{ h.per }} from {{ h.effective_date }}: {{ h.status }}. "{{ h.reason }}"</li></ul>
        </details>
        <label :for="'r' + s.id">Your reason for the decision</label>
        <textarea :id="'r' + s.id" v-model="reasons[s.id]" maxlength="500" style="min-height:3rem" />
        <p v-if="msgs[s.id]" :class="['banner', msgs[s.id].kind]" role="alert">{{ msgs[s.id].text }}</p>
        <button :disabled="busy === s.id" @click="decideOne(s, 'approved')">Approve</button>
        <button class="danger" style="margin-left:.4rem" :disabled="busy === s.id" @click="decideOne(s, 'rejected')">Reject</button>
      </article>
    </section>

    <section class="card" aria-labelledby="x">
      <h2 id="x">Keep SAP in step</h2>
      <p class="hint">This system never writes to SAP. Export the approved prices and enter them in SAP (info record, condition PB00). The next SAP export then brings them back here through the import.</p>
      <button @click="exportCsv(true)">Export new approved prices</button>
      <button class="ghost" style="margin-left:.4rem" @click="exportCsv(false)">Export all approved prices again</button>
      <p v-if="exportMsg" class="banner good" role="status">{{ exportMsg }}</p>
    </section>

    <section class="card" aria-labelledby="d">
      <h2 id="d">Recent decisions</h2>
      <p v-if="!decided?.length" class="empty">No decisions yet.</p>
      <div v-else class="tablewrap"><table>
        <thead><tr><th scope="col">#</th><th scope="col">Supplier</th><th scope="col">Item</th><th scope="col" class="n">Price</th><th scope="col">Effective</th>
          <th scope="col">Decision</th><th scope="col">Why</th><th scope="col">In SAP export</th></tr></thead>
        <tbody><tr v-for="s in decided" :key="s.id">
          <td>{{ s.id }}</td><td>{{ s.vendor_name }}</td><td>{{ s.material }} {{ s.description }}</td>
          <td class="n">{{ s.price }} {{ s.currency }}/{{ s.per }}</td><td>{{ s.effective_date }}</td>
          <td><span :class="['badge', 's-' + s.status]">{{ s.status }}</span><div class="small muted">{{ s.decided_by_email }}</div></td>
          <td>{{ s.decision_reason }}</td><td class="small">{{ s.status === 'approved' ? (s.exported_at ? s.exported_at.slice(0, 10) : 'not yet') : '' }}</td>
        </tr></tbody>
      </table></div>
    </section>
  </div>
</template>
