<script setup lang="ts">
import { submissionSchema, CURRENCIES, PER, todayMY } from '#shared/schemas'

const { data: me } = await useFetch<any>('/api/auth/me')
const { data: items, pending: itemsLoading, error: itemsError } = await useFetch<any[]>('/api/supplier/items')
const { data: history, refresh: refreshHistory, pending: histLoading } = await useFetch<any[]>('/api/supplier/submissions')

const form = reactive({ material: '', price: '', currency: 'MYR', per: 1, effectiveDate: '', reason: '' })
const errors = ref<Record<string, string>>({})
const message = ref<{ kind: string, text: string } | null>(null)
const busy = ref(false)
const minDate = todayMY()

const selected = computed(() => items.value?.find(i => i.material === form.material))
watch(selected, (s) => {
  if (s?.current) { form.currency = s.current.currency; form.per = s.current.per }
})
// instant feedback: % change against the price in force (same currency only; the server converts others)
const preview = computed(() => {
  const c = selected.value?.current
  const p = Number(form.price)
  if (!c || !p || c.currency !== form.currency) return null
  const pct = ((p / form.per) - (Number(c.price) / c.per)) / (Number(c.price) / c.per) * 100
  return Number.isFinite(pct) ? pct : null
})

async function submit() {
  message.value = null
  const v = submissionSchema.safeParse(form)
  errors.value = {}
  if (!v.success) {
    for (const i of v.error.issues) errors.value[String(i.path[0])] = i.message
    return
  }
  busy.value = true
  try {
    const r: any = await $fetch('/api/supplier/submissions', { method: 'POST', body: form })
    message.value = { kind: 'good', text: `Submitted (#${r.id}). Status: pending approval by the item manager.` +
      (r.large_change ? ` The change of ${r.change_pct}% is above the review limit and is flagged for extra checking.` : '') }
    Object.assign(form, { price: '', reason: '', effectiveDate: '' })
    await refreshHistory()
  }
  catch (e) {
    errors.value = fieldErrors(e)
    message.value = { kind: 'bad', text: errorText(e) }
  }
  finally { busy.value = false }
}
const fmtPct = (v: any) => (v === null || v === undefined ? '' : (Number(v) > 0 ? '+' : '') + Number(v).toFixed(2) + '%')
</script>

<template>
  <div>
    <section class="card" aria-labelledby="formTitle">
      <h2 id="formTitle">Submit a new price</h2>
      <p class="hint">Signed in for <strong>{{ me?.vendor?.name }}</strong>. You see and change only your company's items.</p>
      <p v-if="itemsLoading">Loading your items…</p>
      <p v-else-if="itemsError" class="err" role="alert">Your items could not be loaded. Please reload the page.</p>
      <p v-else-if="!items?.length" class="empty">No items are linked to your company in SAP yet. Please contact the item manager.</p>
      <form v-else novalidate @submit.prevent="submit">
        <label for="material">Item</label>
        <select id="material" v-model="form.material" :aria-invalid="!!errors.material" aria-describedby="material-e">
          <option value="" disabled>Choose an item…</option>
          <option v-for="i in items" :key="i.material" :value="i.material">{{ i.material }} {{ i.description }}</option>
        </select>
        <p v-if="errors.material" id="material-e" class="err">{{ errors.material }}</p>
        <p v-if="selected?.current" class="hint">
          Price in force today: <strong>{{ selected.current.price }} {{ selected.current.currency }}</strong> per {{ selected.current.per }}
          ({{ selected.current.source }}, since {{ selected.current.since }})
        </p>
        <div class="grid">
          <div>
            <label for="price">New price</label>
            <input id="price" v-model="form.price" inputmode="decimal" placeholder="e.g. 12.50" :aria-invalid="!!errors.price" aria-describedby="price-e">
            <p v-if="errors.price" id="price-e" class="err">{{ errors.price }}</p>
          </div>
          <div>
            <label for="currency">Currency</label>
            <select id="currency" v-model="form.currency"><option v-for="c in CURRENCIES" :key="c">{{ c }}</option></select>
          </div>
          <div>
            <label for="per">Price per</label>
            <select id="per" v-model.number="form.per"><option v-for="p in PER" :key="p" :value="p">{{ p }} units</option></select>
          </div>
          <div>
            <label for="eff">Effective date</label>
            <input id="eff" v-model="form.effectiveDate" type="date" :min="minDate" :aria-invalid="!!errors.effectiveDate" aria-describedby="eff-e">
            <p v-if="errors.effectiveDate" id="eff-e" class="err">{{ errors.effectiveDate }}</p>
          </div>
        </div>
        <p v-if="preview !== null" :class="['banner', Math.abs(preview) > 30 ? 'warn' : '']" aria-live="polite">
          Change against the price in force: <strong :class="preview > 0 ? 'up' : 'down'">{{ fmtPct(preview) }}</strong>
          <span v-if="Math.abs(preview) > 30">. Above 30 %: it will be flagged and the item manager will check the reason closely.</span>
        </p>
        <label for="reason">Reason for the change (required)</label>
        <textarea id="reason" v-model="form.reason" maxlength="500" :aria-invalid="!!errors.reason" aria-describedby="reason-h reason-e" />
        <p id="reason-h" class="hint">Explain what changed, for example "Copper (LME) up 12 % since June" or "New import duty from 1 April". "Price up" or "see email" is not accepted.</p>
        <p v-if="errors.reason" id="reason-e" class="err">{{ errors.reason }}</p>
        <p v-if="message" :class="['banner', message.kind]" role="status">{{ message.text }}</p>
        <button type="submit" :disabled="busy">{{ busy ? 'Submitting…' : 'Submit for approval' }}</button>
      </form>
    </section>

    <section class="card" aria-labelledby="histTitle">
      <h2 id="histTitle">My submissions</h2>
      <p class="hint">Every submission is kept, with its status. Nothing is overwritten.</p>
      <p v-if="histLoading">Loading…</p>
      <p v-else-if="!history?.length" class="empty">You have not submitted any prices yet.</p>
      <div v-else class="tablewrap">
        <table>
          <thead><tr><th scope="col">#</th><th scope="col">Submitted</th><th scope="col">Item</th><th scope="col" class="n">Price</th>
            <th scope="col" class="n">Change</th><th scope="col">Effective</th><th scope="col">Your reason</th><th scope="col">Status</th></tr></thead>
          <tbody>
            <tr v-for="s in history" :key="s.id">
              <td>{{ s.id }}</td><td class="small">{{ s.submitted_at.slice(0, 16).replace('T', ' ') }} UTC</td>
              <td>{{ s.material }} {{ s.description }}</td>
              <td class="n">{{ s.price }} {{ s.currency }}/{{ s.per }}</td>
              <td class="n" :class="Number(s.change_pct) > 0 ? 'up' : 'down'">{{ fmtPct(s.change_pct) }}<span v-if="s.large_change"> ⚑</span></td>
              <td>{{ s.effective_date }}</td><td>{{ s.reason }}</td>
              <td><span :class="['badge', 's-' + s.status]">{{ s.status }}</span>
                <div v-if="s.decision_reason" class="small muted">{{ s.decision_reason }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
