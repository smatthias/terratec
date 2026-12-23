<script setup>
import {inject,ref,computed,watch,defineAsyncComponent} from 'vue';
import {compareQuotes,quoteKey,customerKey,decimalUnits,salesTotals,customerSummary,money,customerQuote} from '../shared/sales.mjs';

const ProfitPanel=defineAsyncComponent(()=>import('./ProfitPanel.vue'));
const overview=inject('overviewRevision',ref(0));
const props=defineProps({refreshKey:Number,busy:Boolean});
defineEmits(['open']);
const rows=ref([]),waiting=ref(false),message=ref(''),customer=ref(''),choice=ref(''),compare=ref('');
const discount=ref('0'),tax=ref('0'),confirmed=ref(false),amount=ref(''),reference=ref('');
const customers=computed(()=>[...new Map(rows.value.map(q=>[customerKey(q),q.customer||q.jobName]))]);
const history=computed(()=>rows.value.filter(q=>!customer.value||customerKey(q)===customer.value));
const summary=computed(()=>customerSummary(history.value));
const selected=computed(()=>history.value.find(q=>quoteKey(q)===choice.value));
const alternatives=computed(()=>history.value.filter(q=>selected.value&&quoteKey(q)!==choice.value&&
  q.currency===selected.value.currency&&customerKey(q)===customerKey(selected.value)));
const other=computed(()=>alternatives.value.find(q=>quoteKey(q)===compare.value));
const delta=computed(()=>other.value&&compareQuotes(selected.value,other.value));
const terms=computed(()=>{
  const q=selected.value;
  if(!q)return null;
  try{return q.order??salesTotals(q,decimalUnits(discount.value),decimalUnits(tax.value));}
  catch(e){return {error:e.message};}
});
function describe(q){
  return [q.customer||'Unassigned',q.jobName,'r'+q.revision,q.reference||q.quoteId.slice(0,8),
    q.status,money(q.totalCents,q.currency)].join(' · ');
}
function reset(){
  confirmed.value=false;amount.value='';reference.value='';compare.value='';discount.value='0';tax.value='0';
}
watch(customer,()=>{choice.value='';reset();});
watch(choice,reset);
watch([discount,tax],()=>confirmed.value=false);
let pending=false;
async function request(body){
  if(waiting.value){if(!body)pending=true;return;}
  waiting.value=true;message.value='';confirmed.value=false;
  try{
    const response=await fetch('/api/sales',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    rows.value=result;
    if(body)overview.value++;
    if(body?.action==='costs')message.value='Actual costs saved.';
    else if(body){reset();message.value=body.action==='convert'?'Order created locally.':'Payment recorded locally.';}
  }catch(e){message.value=e.message;if(!body)rows.value=[];}
  finally{waiting.value=false;if(pending){pending=false;request();}}
}
watch(()=>props.refreshKey,()=>request(),{immediate:true});
function convert(){
  const q=selected.value,t=terms.value;
  request({action:'convert',key:choice.value,sourceSha256:q.sourceSha256,
    discountBps:t.discountBps,taxBps:t.taxBps,expectedTotal:t.total,confirmed:confirmed.value});
}
function payment(){
  const order=selected.value.order;
  try{
    request({action:'payment',key:choice.value,orderId:order.id,expectedCount:order.payments.length,
      amount:decimalUnits(amount.value),reference:reference.value.trim()});
  }catch(e){message.value=e.message;}
}
function print(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([customerQuote(selected.value,terms.value)],{type:'text/html;charset=utf-8'}));
  a.download='quotation-'+selected.value.quoteId+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
</script>
<template>
<section class="sales" aria-label="Customer sales">
  <h4>Customer sales</h4>
  <p class="hint">Local estimates and manual payments. No payment is collected. Orders leave saved quotes, billing exports and workshop assignments unchanged. Preview rates persist only when converted. Restored copies appear in quote counts.</p>
  <button type="button" :disabled="waiting" @click="request()">Refresh sales</button>
  <p role="status">{{ message }}</p>
  <fieldset :disabled="waiting||busy">
    <label>Sales customer<select v-model="customer">
      <option value="">All customers</option>
      <option v-for="[key,name] in customers" :key="key" :value="key">{{ name }} · {{ key.startsWith('name:')?'name match':key.slice(0,11) }}</option>
    </select></label>
    <p v-if="!summary.length">No quote history available.</p>
    <article v-for="group in summary" :key="group.currency">
      <strong>{{ group.currency }} · {{ group.orders }} orders</strong>
      <p>{{ group.accepted }} accepted / {{ group.quotes }} quotes</p>
      <p>Ordered {{ money(group.billed,group.currency) }} · Paid {{ money(group.paid,group.currency) }}</p>
      <b>Outstanding {{ money(group.balance,group.currency) }}</b>
    </article>
    <label>Quote history<select aria-label="Quote history" v-model="choice">
      <option value="">Select a quote</option>
      <option v-for="q in history" :key="quoteKey(q)" :value="quoteKey(q)">{{ describe(q) }}{{ q.restored?' · restored':'' }}{{ q.order?' · ordered':'' }}</option>
    </select></label>
    <ProfitPanel :money="money" :parse="decimalUnits" :order-key="choice" v-if="history.length" :rows="history" :selected="selected" @save="request"/>
    <template v-if="selected">
      <p>{{ describe(selected) }} · {{ selected.createdAt.slice(0,10) }}</p>
      <button type="button" @click="$emit('open',selected)">Open saved revision</button>
      <label v-if="alternatives.length">Compare with<select v-model="compare">
        <option value="">Choose another saved quote</option>
        <option v-for="q in alternatives" :key="quoteKey(q)" :value="quoteKey(q)">{{ describe(q) }}</option>
      </select></label>
      <p v-if="delta">Selected minus comparison · {{ money(delta.amount,selected.currency) }} · {{ delta.panels }} panels · {{ delta.sheets }} sheets</p>
      <template v-if="!selected.order">
        <label>Discount %<input v-model="discount" inputmode="decimal"></label>
        <label>Tax % after discount<input v-model="tax" inputmode="decimal"></label>
      </template>
      <p v-if="terms.error" role="alert">{{ terms.error }}</p>
      <template v-else>
        <p>Discount {{ terms.discountBps/100 }}% · {{ money(terms.discount,selected.currency) }}</p>
        <p>Net {{ money(terms.net,selected.currency) }} · Tax {{ terms.taxBps/100 }}% · {{ money(terms.tax,selected.currency) }}</p>
        <strong data-testid="sales-total">Total {{ money(terms.total,selected.currency) }}</strong>
        <p>Estimated profit {{ money(terms.profit,selected.currency) }} · Margin {{ terms.margin===null?'—':terms.margin.toFixed(1)+'%' }}</p>
        <button type="button" @click="print">Export customer quotation</button>
        <template v-if="selected.order">
          <h4>Order {{ selected.order.id }}</h4>
          <p>Recorded {{ money(terms.paid,selected.currency) }} · Balance {{ money(terms.total-terms.paid,selected.currency) }}</p>
          <p v-for="p in terms.payments" :key="p.reference">{{ p.at.slice(0,10) }} · {{ p.reference }} · {{ money(p.amount,selected.currency) }}</p>
          <template v-if="terms.total>terms.paid">
            <label>Received amount<input v-model="amount" inputmode="decimal"></label>
            <label>Payment reference<input v-model="reference" maxlength="100"></label>
            <button type="button" :disabled="!amount||!reference.trim()" @click="payment">Record received payment</button>
          </template>
          <p v-else>Settled</p>
        </template>
        <p v-else-if="rows.some(q=>q.jobId===selected.jobId&&q.revision===selected.revision&&q.order)" class="hint">Another quote on this revision already has an order.</p>
        <template v-else-if="selected.status==='accepted'&&selected.latest&&!selected.restored&&selected.customer">
          <label><input type="checkbox" v-model="confirmed"> I verified the customer's agreement to this adjusted total.</label>
          <button type="button" :disabled="!confirmed" @click="convert">Convert to local order</button>
        </template>
        <p v-else>Conversion needs an accepted customer quote on the latest original job revision.</p>
      </template>
    </template>
  </fieldset>
</section>
</template>
<style scoped>
.sales{padding:10px;border:1px solid #72869966;border-radius:10px;overflow-wrap:anywhere}
.sales fieldset,.sales label{display:grid;min-width:0;gap:6px}.sales fieldset{border:0;padding:0}
.sales input:not([type=checkbox]),.sales select{width:100%;min-width:0;max-width:100%;box-sizing:border-box}
.sales article{padding:10px;border-radius:8px;background:#599bb71a}.sales p{margin:5px 0}
</style>
