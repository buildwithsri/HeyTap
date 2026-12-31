import {$,button,dialog,field,icon,modal,options,toast} from '/js/components/ui.js'
import {badge,esc,matches,money,stamp,states,title} from '/js/utils/format.js'
import {request} from '/js/api.js'

const services=['flights','trains','events']
const day=value=>new Date(value+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})

export function bookingRows(rows,scope=''){
  return rows.length?`<div class="scroll" tabindex="0"><table aria-label="Reservations">
    <thead><tr><th>${scope==='events'?'Attendee':scope==='trains'?'Passengers':'Service'}</th><th>Reservation</th><th>Travel or event date</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>${rows.map(row=>`<tr>
      <td data-label="${scope==='events'?'Attendee':scope==='trains'?'Passengers':'Service'}">${scope?`<div class="booking-title">${esc(row.names)}<small>${esc(row.email)}</small></div>`:`<span class="service-name">${icon(row.service)} ${title(row.service)}</span>`}</td>
      <td data-label="Reservation"><div class="booking-title"><strong>${esc(row.title)}</strong><small>${esc(row.reference)}</small>${scope?`<small>${esc(row.details)}</small>`:''}</div></td>
      <td data-label="Date">${day(row.date)}</td>
      <td data-label="Amount">${money(row.amount)}</td>
      <td data-label="Status">${badge(row.status)}</td>
      <td data-label="Action">${button('View','review:'+row.service+':'+row.reference,'right','plain')}</td>
    </tr>`).join('')}</tbody></table></div>`:'<p class="empty">No matching reservations.</p>'
}

export function reservations(rows,initial,scope=''){
  const heading=scope==='trains'?'Train bookings':scope==='events'?'Event registrations':'Reservations'
  const limit=10
  const current=initial.listing?rows.find(r=>r.listing===initial.listing):null
  $('#main').innerHTML=`
    <div class="heading"><h1>${heading}</h1>
      <a class="primary" id="export">${icon('download')}Export CSV</a>
    </div>
    <section class="card recent">
    <form class="toolbar">
      <label class="search">${icon('search')}<input type="search" name="q" id="search" aria-label="Search reservations" placeholder="Reference, name or route"></label>
      ${scope?`<input type="hidden" name="service" value="${scope}">`:`<select name="service" aria-label="Service">${options([['','All services'],...services])}</select>`}
      <select name="status" aria-label="Status">${options([['','All statuses'],...states])}</select>
      <label class="date">Travel or event date<input type="date" name="date"></label>
      <button type="reset" class="plain">Reset</button>
    </form>
    <div id="scope"></div>
    <div id="booking-list"></div>
    <footer class="pager"><span role="status"></span>
      <button aria-label="Previous page">${icon('left')}</button><button aria-label="Next page">${icon('right')}</button>
    </footer></section>`
  const form=$('.toolbar')
  for(const control of form.querySelectorAll('[name]'))if(control.type!=='hidden')control.value=initial[control.name]||''
  let listing=initial.listing||''
  let page=Math.max(0,parseInt(initial.page)||0)
  const [prev,next]=document.querySelectorAll('.pager button')
  function draw(){
    const filters=Object.fromEntries(new FormData(form))
    const {service,status,date,q}=filters
    if(listing)filters.listing=listing
    const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v))
    $('#scope').innerHTML=listing?`<button class="plain" type="button">${icon('close')}${esc(current?.title||listing)} · ${esc(listing)}</button>`:''
    $('#export').href='/api/admin/reservations.csv?'+params
    const filtered=rows.filter(row=>(!service||row.service===service)&&(!status||row.status===status)
      &&(!date||row.date===date)&&(!listing||row.listing===listing)
      &&matches(q,row.reference,row.title,row.details,row.names))
    page=Math.max(0,Math.min(page,Math.ceil(filtered.length/limit)-1))
    const start=page*limit
    $('#booking-list').innerHTML=bookingRows(filtered.slice(start,start+limit),scope)
    $('.pager span').textContent=filtered.length?`${start+1}–${Math.min(start+limit,filtered.length)} of ${filtered.length}`:'0 results'
    prev.disabled=page===0
    next.disabled=start+limit>=filtered.length
    if(page)params.set('page',page)
    if(scope)params.delete('service')
    else params.set('view','reservations')
    history.replaceState(null,'',location.pathname+(params.size?'?'+params:''))
  }
  form.onsubmit=e=>e.preventDefault()
  form.oninput=e=>{if(e.target.name==='service')listing='';page=0;draw()}
  form.onreset=()=>{listing='';page=0;queueMicrotask(draw)}
  $('#scope').onclick=()=>{listing='';page=0;draw()}
  prev.onclick=()=>{page--;draw()}
  next.onclick=()=>{page++;draw()}
  if(location.hash==='#search')$('#search').focus()
  draw()
}

function update(row,status,refresh){
  const cancel=status==='cancelled'
  const label=cancel?'Cancel booking':'Confirm booking'
  modal(label+'?',`<p>${esc(row.reference)} · ${esc(row.title)}</p>
    <p>${cancel?'This releases the reservation for everyone in this booking.':'This confirms a demo booking. No payment will be collected.'}</p>
    ${cancel?field('Cancellation reason','reason','','text','maxlength="150"'):''}`,
    label,async data=>{
      const ref=encodeURIComponent(row.reference)
      const flight=row.service==='flights'
      const url=flight?'bookings/'+ref+'/status':'reservations/'+row.service+'/'+ref+'/status'
      await request(url,'PATCH',flight?{status,...data}:{status,previous:row.status,...data})
      await refresh()
      toast('Booking '+status)
    },cancel)
}

export function bindReviews(main,rows,refresh){
  main.onclick=e=>{
    const action=e.target.closest('button')?.dataset.action
    if(!action?.startsWith('review:'))return
    const [,service,ref]=action.split(':')
    const row=rows.find(r=>r.service===service&&r.reference===ref)
    const canChange=['pending','confirmed'].includes(row.status)
    modal('Booking '+ref,`
      <div class="heading"><h3>${icon(service)} ${esc(row.title)}</h3>${badge(row.status)}</div>
      <p>${day(row.date)} · ${esc(row.details)}</p>
      <p>${esc(row.names)}${row.email?`<br>${esc(row.email)} · ${esc(row.phone)}`:''}</p>
      <strong>Total · ${money(row.amount)}</strong>
      <h3>Status history</h3>
      ${row.status_history.map(h=>`<p>${badge(h.status)} ${stamp(h.at)} IST ${esc(h.reason)}</p>`).join('')}
      ${service==='flights'?`<a href="/pages/admin/flights/bookings.html?q=${encodeURIComponent(ref)}">Open flight booking ${icon('arrow')}</a>`:''}
      <div class="actions">
        ${row.status==='pending'?button('Confirm booking','approve','check'):''}
        ${canChange?button('Cancel booking','release','','plain destructive'):''}
      </div>`)
    if(row.status==='pending')$('[data-action=approve]',dialog).onclick=()=>update(row,'confirmed',refresh)
    if(canChange)$('[data-action=release]',dialog).onclick=()=>update(row,'cancelled',refresh)
  }
}
