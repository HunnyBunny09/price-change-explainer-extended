<script setup lang="ts">
import { todayMY } from '#shared/schemas'

const { data: products } = await useFetch<any[]>('/api/procurement/products')
const form = reactive({ product: '', asOf: todayMY(), includePending: false })
const rc = ref<any>(null); const ai = ref<any>(null)
const loading = ref(false); const aiBusy = ref(false); const error = ref(''); const elapsed = ref(0)
let timer: any = null

const STATUS: Record<string, string> = { explained: 'Explained', partly_explained: 'Partly explained',
  contradictory: 'Reason contradicts the change', no_reason_recorded: 'No reason recorded',
  not_from_submission: 'Changed before the portal (no submission)' }

async function load() {
  error.value = ''; ai.value = null
  if (!form.product) { error.value = 'Choose a product.'; return }
  loading.value = true
  try { rc.value = await $fetch('/api/procurement/recost', { method: 'POST', body: form }) }
  catch (e) { error.value = errorText(e); rc.value = null }
  finally { loading.value = false }
}
async function explainAi() {
  error.value = ''; aiBusy.value = true; elapsed.value = 0
  timer = setInterval(() => elapsed.value++, 1000)
  try { ai.value = await $fetch('/api/procurement/explain', { method: 'POST', body: form }) }
  catch (e) { error.value = errorText(e) }
  finally { aiBusy.value = false; clearInterval(timer) }
}
const m = (v: any) => (v == null ? '–' : (Number(v) > 0 ? '+' : '') + Number(v).toFixed(4))
const cls = (v: any) => (Number(v) > 0.00005 ? 'up' : Number(v) < -0.00005 ? 'down' : '')
const changed = computed(() => (rc.value?.items || []).filter((i: any) => Number(i.vsOld) !== 0 || Number(i.vsSap) !== 0)
  .sort((a: any, b: any) => Math.abs(b.vsOld) - Math.abs(a.vsOld)))
const aiItem = (c: string) => ai.value?.answer.items.find((i: any) => i.component === c)
</script>

<template>
  <div>
    <section class="card" aria-labelledby="t">
      <h2 id="t">Why did a product's cost change?</h2>
      <form class="grid" novalidate @submit.prevent="load">
        <div><label for="p">Product</label>
          <select id="p" v-model="form.product"><option value="" disabled>Choose…</option>
            <option v-for="p in products" :key="p.id" :value="p.id">{{ p.id }} {{ p.name }}</option></select></div>
        <div><label for="d">Cost as of (date)</label><input id="d" v-model="form.asOf" type="date">
          <p class="hint">Approved prices count from their effective date.</p></div>
        <div><label class="small" style="font-weight:400"><input v-model="form.includePending" type="checkbox" style="width:auto">
          Include pending submissions (what-if)</label>
          <button type="submit" :disabled="loading">{{ loading ? 'Calculating…' : 'Show cost' }}</button></div>
      </form>
      <p v-if="error" class="banner bad" role="alert">{{ error }}</p>
    </section>

    <template v-if="rc">
      <section class="card" aria-labelledby="c">
        <h2 id="c">{{ rc.product }} {{ rc.description }}</h2>
        <div class="tablewrap"><table>
          <thead><tr><th scope="col">Material cost</th><th scope="col" class="n">MYR</th><th scope="col">Source</th></tr></thead>
          <tbody>
            <tr><td>Last year (FY2025 BOM sheet)</td><td class="n">{{ Number(rc.totalOld).toFixed(4) }}</td><td class="small muted">{{ rc.sources.old }}</td></tr>
            <tr><td>SAP today (costed BOM, {{ rc.sapCostingDate }})</td><td class="n">{{ Number(rc.totalSap).toFixed(4) }}</td><td class="small muted">{{ rc.sources.sap }}</td></tr>
            <tr><td><strong>Re-costed as of {{ rc.asOf }}</strong> with approved{{ rc.includePending ? ' and pending' : '' }} submissions</td>
              <td class="n"><strong>{{ rc.totalNew }}</strong></td><td class="small">change vs last year
              <strong :class="cls(rc.changeVsOld)">{{ m(rc.changeVsOld) }} ({{ rc.pctVsOld }}%)</strong>, vs SAP today
              <strong :class="cls(rc.changeVsSap)">{{ m(rc.changeVsSap) }}</strong></td></tr>
          </tbody></table></div>
        <p :class="['banner', rc.reproduction.ok ? 'good' : 'bad']">
          <template v-if="rc.reproduction.ok">Check: without submissions our re-costing gives {{ rc.reproduction.ours }} MYR, the same as SAP ({{ rc.reproduction.sap }}).</template>
          <template v-else>Warning: our re-costing without submissions ({{ rc.reproduction.ours }}) differs from SAP ({{ rc.reproduction.sap }}). Check the last import.</template>
        </p>
        <button :disabled="aiBusy" @click="explainAi">{{ aiBusy ? `Asking the AI… ${elapsed} s` : 'Explain with AI' }}</button>
        <p v-if="aiBusy" class="hint" role="status" aria-live="polite">Usually 15 to 30 seconds. If the AI does not answer in time you still get the suppliers' reasons.</p>
      </section>

      <section v-if="ai" class="card" aria-labelledby="a">
        <h2 id="a">Explanation</h2>
        <p v-if="ai.meta.mode !== 'ai'" class="banner warn">{{ ai.answer.headline }}</p>
        <p v-else>{{ ai.answer.headline }}</p>
        <ul v-if="ai.answer.themes.length"><li v-for="t in ai.answer.themes" :key="t.theme"><strong>{{ t.theme }}:</strong> {{ t.summary }}
          <span class="small muted">{{ t.refs.join(', ') }}</span></li></ul>
        <div v-if="ai.answer.data_concerns.length" class="banner warn"><strong>Data concerns</strong>
          <ul><li v-for="(d, i) in ai.answer.data_concerns" :key="i">{{ d }}</li></ul></div>
      </section>

      <section class="card" aria-labelledby="it">
        <h2 id="it">Items that changed (largest change vs last year first)</h2>
        <p v-if="!changed.length" class="empty">No item changed.</p>
        <article v-for="i in changed" :key="i.component" style="border-top:1px solid var(--line);padding:.6rem 0">
          <h3 style="font-size:1rem;margin:0">{{ i.component }} {{ i.description }}:
            <span :class="cls(i.vsOld)">{{ m(i.vsOld) }} MYR vs last year</span>,
            <span :class="cls(i.vsSap)">{{ m(i.vsSap) }} vs SAP today</span>
            <span v-if="aiItem(i.component)" class="badge" style="margin-left:.3rem">{{ STATUS[aiItem(i.component).status] }}</span></h3>
          <p v-if="aiItem(i.component)" style="margin:.25rem 0">{{ aiItem(i.component).explanation }}</p>
          <div class="tablewrap"><table>
            <thead><tr><th scope="col">Supplier</th><th scope="col" class="n">SAP price</th><th scope="col" class="n">Price used</th><th scope="col" class="n">Change</th>
              <th scope="col">Submission (supplier's reason, date, status)</th></tr></thead>
            <tbody><tr v-for="s in i.suppliers" :key="s.vendorId">
              <td>{{ s.supplier }}</td><td class="n">{{ s.sapPrice }} {{ s.sapCurrency }}/{{ Number(s.sapPer) }}</td>
              <td class="n">{{ s.price }} {{ s.currency }}/{{ Number(s.per) }}</td>
              <td class="n" :class="cls(s.changePct)">{{ s.changePct == null ? '' : (Number(s.changePct) > 0 ? '+' : '') + s.changePct + '%' }}</td>
              <td><template v-if="s.submission">
                <strong>S{{ s.submission.id }}</strong> <q>{{ s.submission.reason }}</q>
                <div class="small muted">effective {{ s.submission.effectiveDate }}, submitted {{ s.submission.submittedAt.slice(0, 10) }},
                  <span :class="['badge', 's-' + s.submission.status]">{{ s.submission.status }}</span>
                  <span v-if="s.submission.largeChange"> ⚑ large change</span></div></template>
                <span v-else class="muted small">no submission (SAP price)</span></td>
            </tr></tbody></table></div>
          <p class="small muted">Sources: {{ i.sources.old }}; {{ i.sources.sap }}</p>
        </article>
      </section>

      <section v-if="ai?.checks?.length" class="card"><h2>Checks on the AI answer (corrected by code)</h2>
        <ul><li v-for="(c, k) in ai.checks" :key="k">{{ c }}</li></ul></section>
      <p v-if="ai" class="small muted">mode {{ ai.meta.mode }} · model {{ ai.meta.model }} · prompt {{ ai.meta.prompt }} ·
        tokens {{ ai.meta.tokensIn }}/{{ ai.meta.tokensOut }} · {{ ai.meta.latencyMs }} ms · est. USD {{ ai.meta.costUsd }}</p>
    </template>
  </div>
</template>
