import {$,button,field,icon,modal,options,toast} from '/js/components/ui.js'
import {badge,esc,matches,money,states,title} from '/js/utils/format.js'
import {customer} from '/js/api.js'
import {friendly} from './trains.js'

let filters={}
export function historyView(rows,refresh,account){
  if(!document.querySelector('#reservations'))filters={}
  $('#main').innerHTML=`<div class="wrap journey">
    <div class="heading">
      <h1>My bookings</h1>
      <div class="actions">${account.admin?'<a href="/pages/admin/dashboard.html">Admin dashboard</a>':''}
        <a class="primary" href="#search">Find flights</a>
      </div>
    </div>
    <p>${account.user?'Signed in as '+esc(account.user.email):'Guest history · This browser only'} · Demo reservations only</p>
    <div class="filters">
      <label>Search<input name="q" type="search" value="${esc(filters.q)}" placeholder="Reference, route or name"></label>
      <label>Service<select name="service">${options([['','All services'],'flights','trains','events'],filters.service)}</select></label>
      <label>Status<select name="status">${options([['','All statuses'],...states],filters.status)}</select></label>
      ${button('Reset','clear','','plain')}
    </div>
    <div class="stack" id="reservations" aria-live="polite"></div>
  </div>`
  const controls=$('.journey .filters')
  const list=$('#reservations')
  controls.oninput=()=>{
    filters=Object.fromEntries([...controls.querySelectorAll('input,select')].map(c=>[c.name,c.value]))
    const {q,service,status}=filters
    list.innerHTML=rows.filter(b=>(!service||service===b.service)&&(!status||status===b.status)
      &&matches(q,b.reference,b.title,b.details,b.names)).map(b=>`
      <article class="card listing">
        <div class="tile">${icon(b.service)}</div>
        <div class="listing-body">
          <small>${title(b.service)} · ${esc(b.reference)} · ${friendly(b.date)}</small>
          <h2>${esc(b.title)}</h2>
          <p>${esc(b.details)}</p><p>${esc(b.names)}</p>
          ${b.email?`<p>${esc(b.email)} · ${esc(b.phone)}</p>`:''}
        </div>
        <div class="reservation-price">${badge(b.status)}<h3>${money(b.amount)}</h3></div>
        ${b.service==='flights'?
          `<a href="#trip/${encodeURIComponent(b.trip)}">View itinerary</a>`:
          b.status==='pending'?button('Cancel booking','release:'+b.service+':'+b.reference,'','plain destructive'):''}
      </article>`).join('')||`<div class="card empty"><h2>${rows.length?'No matching bookings':'No bookings yet'}</h2>
        <p>${rows.length?'Try a different search or clear the filters.':'Flight, train and event reservations will appear here.'}</p></div>`
  }
  controls.oninput()
  $('[data-action=clear]').onclick=()=>{
    controls.querySelectorAll('input,select').forEach(c=>c.value='')
    controls.oninput()
  }
  list.onclick=e=>{
    const action=e.target.closest('button')?.dataset.action
    if(!action?.startsWith('release:'))return
    const [,service,ref]=action.split(':')
    modal('Cancel '+ref+'?',`<p>This will release the entire reservation.</p>
      ${field('Reason for cancellation','reason','','text','maxlength="150"')}`,'Cancel booking',async data=>{
        await customer('bookings/'+service+'/'+encodeURIComponent(ref)+'/cancel','PATCH',data)
        await refresh()
        toast('Reservation cancelled')
      },true)
  }
}
