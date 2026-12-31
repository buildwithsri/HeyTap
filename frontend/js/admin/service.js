import {$,button,dialog,icon,modal} from '/js/components/ui.js'
import {table} from '/js/components/table.js'
import {esc,matches,money,stamp,today} from '/js/utils/format.js'
import {bookingRows} from './reservations.js'
import {editEvent,editTrain,toggleSales} from './publish.js'

const friendly=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
const label=item=>item.number?item.number+' · '+item.name:item.title
const status=item=>item.date<today()?'ended':item.paused?'paused':'published'
const pill=item=>`<span class="badge ${status(item)==='published'?'confirmed':status(item)==='paused'?'pending':'inactive'}">${({published:'Published',paused:'Paused',ended:'Ended'})[status(item)]}</span>`
const route=item=>item.origin.city+' → '+item.end.city
const records=(ctx,item)=>ctx.rows.filter(row=>row.listing===item.id)
const bookingLink=(ctx,item)=>`<a href="${ctx.link({listing:item.id})}">${records(ctx,item).length} ${ctx.rail?'bookings':'registrations'} ${icon('right')}</a>`
const publishButton=ctx=>button(ctx.rail?'Add train':'Publish event','publish','plus')
const availability=ctx=>`<label class="date">Availability on<input id="journey-date" type="date" value="${ctx.date}" min="${today()}"></label>`
const rate=c=>`<span>${esc(c.code)} · ${money(c.fare*100)}<small>${c.remaining} left</small></span>`
const listingName=item=>button(label(item),'inspect:'+item.id,'','plain record-name')
const dayInfo=item=>item.operating_days.length===7?'Daily':item.operating_days.join(', ')

function dashboard(ctx){
  const {rail,view,url,rows,items,stats,link}=ctx
  const upcoming=items.filter(i=>status(i)==='published'&&(!rail||i.runs))
    .sort((a,b)=>(a.departure||a.date).localeCompare(b.departure||b.date))
  const total=rows.length||1
  const breakdown=['confirmed','pending','cancelled','failed'].map(state=>({
    state,count:rows.filter(r=>r.status===state).length
  }))
  const entry=item=>`<article class="inventory-row">
    <div>${listingName(item)}<small>${rail?esc(route(item))+' · '+item.departure+' – '+item.arrival:friendly(item.date)+' · '+esc(item.venue)}</small></div>
    <div class="class-list">${rail?item.classes.map(rate).join(''):`<span>${money(item.price*100)}<small>${item.seat_map?(96-item.occupied.length)+' seats left':'General admission'}</small></span>`}</div>
    ${bookingLink(ctx,item)}</article>`
  $('#main').innerHTML=`
    <section class="desk-hero service-hero ${view}">
      <div class="today">${icon('calendar')}${friendly(today())} · IST</div>
      <h1>${rail?'Train':'Event'} dashboard</h1>
      <div class="actions">${publishButton(ctx)}<a class="outline" href="${link()}">${icon('bookings')}${rail?'Train bookings':'Registrations'}</a>
      <a class="outline" href="/api/admin/reservations.csv?service=${view}">${icon('download')}Export CSV</a></div>
    </section>
    ${stats(rows,link)}
    <div class="overview">
      <section class="card recent">
        <header><h2>${rail?'Upcoming departures':'Upcoming events'}</h2><a href="${url(ctx.list)}">Manage ${icon('arrow')}</a></header>
        ${rail?`<div class="service-day">${availability(ctx)}</div>`:''}
        ${upcoming.slice(0,4).map(entry).join('')||`<p class="empty">${rail?'No departures left. Choose another date.':'No upcoming events.'}</p>`}
      </section>
      <section class="card summary"><header><h2>Booking status</h2><a href="${link()}">View all</a></header>
        <div class="donut"><svg viewBox="0 0 120 120" aria-hidden="true">
          <circle class="empty-ring" cx="60" cy="60" r="51"/>
          ${breakdown.map(({state,count},i)=>`<circle class="${state}" cx="60" cy="60" r="51" pathLength="100" stroke-dasharray="${count*100/total} 100" stroke-dashoffset="-${100*breakdown.slice(0,i).reduce((n,r)=>n+r.count,0)/total}"/>`).join('')}
        </svg><strong>${rows.length}</strong><small>Total bookings</small></div>
        ${breakdown.map(({state,count})=>`<a class="legend" href="${link({status:state})}"><i class="${state}"></i>${state[0].toUpperCase()+state.slice(1)}<strong>${count}</strong><span>${Math.round(100*count/total)}%</span></a>`).join('')}
      </section>
    </div>
    <section class="card recent"><header><h2>Recent ${rail?'bookings':'registrations'}</h2><a href="${link()}">View all ${icon('arrow')}</a></header>
      ${bookingRows(rows.slice(0,5),view)}
    </section>`
}

function inventory(ctx){
  const {rail,items,initial}=ctx
  const rows=rail?items:[...items].sort((a,b)=>Number(status(a)==='ended')-Number(status(b)==='ended'))
  table({
    heading:rail?'Train schedules':'Event listings',initial,rows,
    placeholder:rail?'Train, number or station':'Event or venue',
    filters:[['status','All statuses',rail?['published','paused']:['published','paused','ended']]],
    columns:[rail?'Train':'Event',rail?'Route':'Venue',rail?'Timetable · IST':'Event date',rail?'Classes':'Admission','Status','Actions'],
    match:(item,f)=>(!f.status||status(item)===f.status)&&matches(f.q,label(item),rail?route(item):item.venue,rail?item.end.code:item.date),
    render:item=>[
      listingName(item)+`<small>${bookingLink(ctx,item)}</small>`,esc(rail?route(item):item.venue),
      rail?`${item.departure} – ${item.arrival}<small>${dayInfo(item)}</small>`:friendly(item.date),
      rail?item.classes.map(c=>esc(c.code)).join(' · '):money(item.price*100)+`<small>${item.seat_map?(96-item.occupied.length)+' seats left':'General admission'}</small>`,
      pill(item),status(item)==='ended'?button('View','inspect:'+item.id,'','plain'):
      `<div class="actions">${button('Edit','modify:'+item.id,'edit','plain')}${button(item.paused?'Resume':'Pause','toggle:'+item.id,'',item.paused?'plain':'plain destructive')}</div>`
    ]
  })
  $('.heading .actions').innerHTML=publishButton(ctx)
}

function inspect(ctx,item){
  const {rail}=ctx
  const active=records(ctx,item).filter(b=>['pending','confirmed'].includes(b.status)).length
  const detail=rail?`
    <h3>${esc(route(item))}</h3>
    <p>${item.departure} – ${item.arrival} IST · ${item.duration} · ${dayInfo(item)}</p>
    <h3>Availability · ${friendly(ctx.date)}</h3>
    ${item.runs&&!item.paused?'':'<p>Sales closed for this departure.</p>'}
    ${item.classes.map(c=>`<div class="heading"><span>${esc(c.name)} · ${esc(c.code)}</span><strong>${money(c.fare*100)} · ${c.remaining} left</strong></div>`).join('')}`:`
    <h3>${friendly(item.date)} · ${esc(item.venue)}</h3>
    <p>${esc(item.description)}</p>
    <strong>${money(item.price*100)} ${item.seat_map?'per seat':'per pass'}</strong>
    ${item.seat_map?`<p>${item.occupied.length} of 96 seats reserved</p><div class="audience">${Array.from({length:96},(_,i)=>{
      const seat=String.fromCharCode(65+Math.floor(i/12))+(i%12+1)
      return `<span class="${item.occupied.includes(seat)?'taken':''}">${seat}</span>`
    }).join('')}</div><small>Blue seats are reserved.</small>`:''}`
  modal(label(item),`<div class="heading">${pill(item)}${bookingLink(ctx,item)}</div>
    ${detail}<p>${active} active reservations</p>
    ${status(item)==='ended'?'':`<div class="actions">${button('Edit','modify:'+item.id,'edit')}${button(item.paused?'Resume sales':'Pause sales','toggle:'+item.id,'','secondary')}</div>`}`)
}

function directory(ctx){
  const {rail,items,initial}=ctx
  const groups=new Map()
  for(const item of items){
    for(const place of rail?[item.origin,item.end]:[{name:item.venue}]){
      const key=place.code||place.name
      if(!groups.has(key))groups.set(key,{...place,items:[]})
      groups.get(key).items.push(item)
    }
  }
  const rows=[...groups.values()]
  table({heading:rail?'Stations':'Venues',rows,initial,placeholder:rail?'Station, city or code':'Venue or event',
    columns:rail?['Station','Code','City','State','Trains','Actions']:['Venue','Events','Upcoming','Registrations','Actions'],
    match:(r,f)=>matches(f.q,r.name,r.city,r.code,r.state,...r.items.map(label)),
    render:r=>[esc(r.name),...(rail?[esc(r.code),esc(r.city),esc(r.state),r.items.length]:
      [r.items.length,r.items.filter(i=>status(i)==='published').length,r.items.reduce((n,i)=>n+records(ctx,i).length,0)]),
      button(rail?'View trains':'View events','place:'+rows.indexOf(r),'right','plain')]
  })
  ctx.places=rows
}

function audit(ctx){
  const rows=ctx.items.flatMap(item=>(item.changes||[]).map(change=>({...change,target:label(item),actor:'Admin'})))
  for(const row of ctx.rows){
    for(const h of row.status_history)rows.push({at:h.at,target:row.reference,actor:h.actor==='admin'?'Admin':'Customer',
      action:'Booking '+(h.status==='pending'?'requested':h.status),detail:[row.title,h.reason].filter(Boolean).join(' · ')})
  }
  rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
  table({heading:ctx.rail?'Train audit log':'Event audit log',rows,initial:ctx.initial,
    placeholder:'Action, listing or reference',filters:[['actor','All actors',[['Admin','Admin'],['Customer','Customer']]]],
    columns:['Time · IST','Action','Record','Actor','Details'],
    match:(r,f)=>(!f.actor||r.actor===f.actor)&&matches(f.q,r.action,r.target,r.detail),
    render:r=>[stamp(r.at),esc(r.action),esc(r.target),r.actor,`<div class="audit-detail">${esc(r.detail)}</div>`]})
}

export function renderService(ctx){
  ctx.rail=ctx.view==='trains'
  ctx.list=ctx.rail?'schedules':'events'
  if(ctx.section==='dashboard')dashboard(ctx)
  else if(ctx.section===ctx.list)inventory(ctx)
  else if(ctx.section==='audit')audit(ctx)
  else directory(ctx)
  if($('#journey-date'))$('#journey-date').onchange=e=>{
    if(e.target.value&&e.target.checkValidity())location.assign(ctx.url('dashboard')+'?date='+e.target.value)
  }
  const handle=e=>{
    const action=e.target.closest('button')?.dataset.action
    if(!action)return
    const [kind,id]=action.split(':')
    const item=ctx.items.find(row=>row.id===id)
    if(kind==='publish'||kind==='modify')return ctx.rail?editTrain(ctx,item):editEvent(ctx,item)
    if(kind==='inspect')return inspect(ctx,item)
    if(kind==='toggle')return toggleSales(ctx,item)
    if(kind==='place'){
      const group=ctx.places[id]
      modal(group.name,group.items.map(row=>`<div class="heading">${listingName(row)}${pill(row)}</div>`).join(''))
    }
  }
  $('#main').addEventListener('click',handle,{signal:ctx.signal})
  dialog.addEventListener('click',handle,{signal:ctx.signal})
}
