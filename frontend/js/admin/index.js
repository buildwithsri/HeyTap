import {$,icon} from '/js/components/ui.js'
import {esc,money,title,today,zone} from '/js/utils/format.js'
import {request} from '/js/api.js'
import {reservations,bindReviews,bookingRows} from './reservations.js'
import {renderService} from './service.js'

const services=['flights','trains','events']
const tile=key=>`<span class="tile ${key}">${icon(key)}</span>`
const filtered=(rows,status)=>rows.filter(r=>r.status===status)

function stats(rows,link){
  const confirmed=filtered(rows,'confirmed')
  const value=confirmed.reduce((sum,row)=>sum+row.amount,0)
  const metrics=[
    ['bookings','All bookings',rows.length,''],
    ['audit','Pending review',filtered(rows,'pending').length,'pending'],
    ['check','Confirmed',confirmed.length,'confirmed'],
    ['rupee','Confirmed value',money(value),'confirmed']
  ]
  return `<div class="desk-metrics">${metrics.map(([symbol,label,count,status])=>`
    <a class="card" href="${link({status})}">${tile(symbol)}<span>${label}</span><strong>${count}</strong></a>`).join('')}</div>`
}

function overview(rows,home,link){
  const date=new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:zone})
  const pending=filtered(rows,'pending')
  return `<section class="desk-hero">
    <div class="today">${icon('calendar')} ${date}</div>
    <h1>Admin overview</h1>
    <div class="actions"><a class="light" href="${link({status:'pending'})}">Review pending (${pending.length}) ${icon('arrow')}</a>
      <a class="outline" href="/api/admin/reservations.csv">${icon('download')} Export CSV</a></div>
    <div class="route-art" aria-hidden="true">
      <svg viewBox="0 0 420 180"><path d="M-15 145 Q70 6 195 90 T445 23" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6 6"/></svg>
      ${services.map(tile).join('')}
    </div>
  </section>
  ${stats(rows,link)}
  <div class="service-cards">${services.map(service=>{
    const set=rows.filter(b=>b.service===service)
    return `<a class="card service-link" href="${home(service)}">
      ${tile(service)}<div><h2>${title(service)}</h2>
      <small>${set.length} booking${set.length===1?'':'s'} · ${filtered(set,'pending').length} pending</small></div>${icon('arrow')}</a>`
  }).join('')}</div>
  <section class="card recent">
    <header><h2>Recent reservations</h2><a href="${link()}">View all ${icon('arrow')}</a></header>
    ${bookingRows(rows.slice(0,5))}
  </section>`
}

let rendering
export async function renderAdmin(view,initial,home,refresh,section){
  rendering?.abort()
  rendering=new AbortController()
  const {signal}=rendering
  const main=$('#main')
  if(view==='support'){
    const {renderSupport}=await import('./support.js')
    const data=await request('support')
    if(!signal.aborted)renderSupport(data,refresh)
    return
  }
  const service=services.includes(view)?view:''
  const link=(params={})=>service?home(view,'bookings')+'?'+new URLSearchParams(params):
    home('reservations')+'&'+new URLSearchParams(params)
  const date=/^\d{4}-\d{2}-\d{2}$/.test(initial.date)&&initial.date>=today()?initial.date:today()
  const [rows,items,options]=await Promise.all([
    request('reservations'+(service?'?service='+service:'')),
    service&&section!=='bookings'?request(view+'/inventory?date='+date):null,
    view==='trains'&&['schedules','dashboard','stations'].includes(section)?request('train-options'):null
  ])
  if(signal.aborted)return
  main.classList.add('desk')
  main.onclick=null
  if(view==='reservations'||section==='bookings')reservations(rows,initial,service)
  else if(view==='overview')main.innerHTML=overview(rows,home,link)
  else renderService({signal,view,section,rows,items,options,date,link,initial,refresh,stats,url:key=>home(view,key)})
  bindReviews(main,rows,refresh)
  $('.finder').onclick=e=>{
    if(view==='reservations'||section==='bookings'){e.preventDefault();$('#search').focus()}
  }
}
