<script setup>
import {computed,ref,watch} from 'vue';
import {inventoryKey} from '../shared/cutting-optimizer.mjs';
import {requirements,forecast,bookKey,readBook,saveBook,euros,draftOrders} from '../shared/procurement.mjs';
const props=defineProps(['recipe','preview','plan','reuse','inventoryRaw']);
const raw=ref(null),book=ref(null),message=ref(''),item=ref(0),vendor=ref(-1);
const name=ref(''),delivery=ref(0),minimum=ref(0),qty=ref(1),reference=ref('');
const price=ref(''),pack=ref(1),days=ref(0);
const needs=computed(()=>requirements(props.recipe,props.preview,props.plan));
const sku=computed(()=>needs.value[item.value]?.sku);
const supplier=computed(()=>book.value?.suppliers[vendor.value]);
const result=computed(()=>{
  try{return forecast(needs.value,book.value);}catch(e){return {error:e.message};}
});
const cash=n=>'€'+(n/100).toFixed(2);
function reload(){
  try{
    raw.value=localStorage.getItem(bookKey);book.value=readBook(raw.value);
    vendor.value=-1;item.value=0;message.value='';
  }catch(e){book.value=null;message.value='Cannot read local inventory. Existing data kept. '+e.message;}
}
reload();
watch([book,sku,vendor],()=>{
  const s=supplier.value,o=s?.offers.find(q=>q.sku===sku.value);
  name.value=s?.name??'';delivery.value=(s?.delivery??0)/100;
  minimum.value=book.value?.minimums.find(m=>m.sku===sku.value)?.qty??0;
  price.value=o?o.cents/100:'';pack.value=o?.pack??1;days.value=o?.days??0;
},{immediate:true});
function update(action){
  try{
    const b=JSON.parse(JSON.stringify(book.value));
    const s=b.suppliers[vendor.value],key=sku.value;
    if(action==='supplier'){
      const fields={name:name.value.trim(),delivery:euros(delivery.value)};
      if(s)Object.assign(s,fields);else b.suppliers.push({...fields,offers:[]});
    }else if(action==='remove'){
      b.suppliers.splice(vendor.value,1);
    }else if(action==='minimum'){
      b.minimums=b.minimums.filter(m=>m.sku!==key);
      if(minimum.value!==0)b.minimums.push({sku:key,qty:minimum.value});
    }else if(action==='quote'||action==='clear'){
      s.offers=s.offers.filter(o=>o.sku!==key);
      if(action==='quote')s.offers.push({sku:key,pack:pack.value,cents:euros(price.value),days:days.value});
    }else{
      if(!Number.isSafeInteger(qty.value)||qty.value<1)throw Error('Use a positive whole quantity');
      b.moves.push({sku:key,delta:action==='receive'?qty.value:-qty.value,reference:reference.value.trim(),at:new Date().toISOString()});
    }
    raw.value=saveBook(localStorage,raw.value,b);
    book.value=b;
    if(action==='remove')vendor.value=-1;
    if(action==='supplier'&&!s)vendor.value=b.suppliers.length-1;
    if(action==='receive'||action==='issue')reference.value='';
    message.value='Saved locally.';
  }catch(e){message.value=e.message;}
}
function download(orders){
  try{
    if(localStorage.getItem(bookKey)!==raw.value)throw Error('Reload inventory before exporting.');
    if(props.reuse&&localStorage.getItem(inventoryKey)!==props.inventoryRaw)throw Error('Offcuts changed. Recalculate production.');
    const data=orders?draftOrders(result.value,props.recipe.name):JSON.stringify({format:'terratec-procurement',version:1,
      project:props.recipe.name,currency:'EUR cents',book:book.value,forecast:result.value},null,2);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([data],{type:orders?'text/html;charset=utf-8':'application/json'}));
    a.download=orders?'draft-purchase-orders.html':'procurement.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }catch(e){message.value=e.message;}
}
</script>
<template>
 <section class="buy" aria-label="Inventory and procurement">
  <b>Cabinet requirements</b>
  <small>Whole units. Edging in millimetres. Stock starts at zero until receipts are entered. Local browser only.</small>
  <button type="button" @click="reload">Reload procurement data</button>
  <p role="status">{{message}}</p>
  <template v-if="book">
    <label>Stock item<select v-model="item"><option v-for="(n,i) in needs" :key="n.sku" :value="i">{{n.sku}}</option></select></label>
    <details>
      <summary>Stock movements and minimum</summary>
      <label>Reserve after production<input type="number" min="0" v-model.number="minimum"></label>
      <button type="button" @click="update('minimum')">Save minimum</button>
      <label>Quantity<input type="number" min="1" v-model.number="qty"></label>
      <label>Movement reference<input v-model="reference" maxlength="160"></label>
      <button type="button" @click="update('receive')">Record receipt</button>
      <button type="button" @click="update('issue')">Record issue</button>
      <ol><li v-for="(m,i) in book.moves.filter(m=>m.sku===sku).reverse()" :key="i">{{m.at}} · {{m.delta}} · {{m.reference}}</li></ol>
    </details>
    <details>
      <summary>Suppliers and prices</summary>
      <label>Supplier<select v-model="vendor"><option :value="-1">New supplier</option><option v-for="(s,i) in book.suppliers" :key="i" :value="i">{{s.name}}</option></select></label>
      <label>Name<input v-model="name" maxlength="160"></label>
      <label>Delivery per order (€)<input type="number" step=".01" v-model="delivery"></label>
      <button type="button" @click="update('supplier')">Save supplier</button>
      <template v-if="supplier">
        <b>{{sku}}</b>
        <label>Units per pack<input type="number" v-model.number="pack"></label>
        <label>Price per pack (€)<input type="number" step=".01" v-model="price"></label>
        <label>Lead days<input type="number" v-model.number="days"></label>
        <button type="button" @click="update('quote')">Save offer</button>
        <button type="button" @click="update('clear')">Remove item offer</button>
        <details><summary>Remove supplier</summary><button type="button" @click="update('remove')">Delete {{supplier.name}} and all offers</button></details>
      </template>
    </details>
    <p v-if="result.error" role="alert">{{result.error}}</p>
    <template v-else>
      <article v-for="r in result.rows" :key="r.sku">
        <b>{{r.sku}}</b>
        <div>Need {{r.need}} · stock {{r.have}} · minimum {{r.min}}</div>
        <strong v-if="r.shortage">Short {{r.shortage}} · </strong>
        <strong v-if="r.min>0&&r.have-r.need<r.min">Below reserve · </strong>
        <span>Buy {{r.buy}}</span>
        <div v-for="o in r.offers" :key="o.name">{{o.name}} · {{o.packs}} × {{o.pack}} · {{cash(o.cost)}} before delivery</div>
      </article>
      <p v-if="result.missing.length">Missing offers · {{result.missing.join(', ')}}</p>
      <template v-else>
        <b>{{cash(result.total)}} including delivery · {{result.days}} lead days</b>
        <div v-for="o in result.orders" :key="o.supplier">{{o.supplier}} · {{cash(o.total)}} including {{cash(o.delivery)}} delivery</div>
        <button type="button" v-if="result.orders.length" @click="download(true)">Export draft purchase orders</button>
      </template>
      <small>Before tax. One supplier per item. Hardware is grouped by planning specification. Verify fit. Rail estimates excluded. Drafts do not send orders or change stock.</small>
      <button type="button" @click="download(false)">Export ledger and forecast JSON</button>
    </template>
  </template>
 </section>
</template>
<style scoped>
.buy{display:grid;min-width:0;gap:8px;overflow-wrap:anywhere}
.buy select,.buy input{max-width:100%}.buy article{padding:7px;border:1px solid #8da6a7;border-radius:6px}
.buy strong{color:#bb6026}.buy ol{max-height:160px;overflow:auto;padding-left:22px}
</style>
