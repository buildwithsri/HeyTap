import {$,icon} from '/js/components/ui.js'
import {esc,find,matches,money,today} from '/js/utils/format.js'
import {customer} from '/js/api.js'
import {available,fare,flightDate} from '/js/modules/flights/inventory.js'
import {shift} from '/js/modules/flights/planner.js'
import {friendly} from './trains.js'
import {supportSection} from './support.js'

const services=[
  ['search','flights','Flights','Compare airfares'],
  ['trains','trains','Trains','Find a departure'],
  ['events','events','Events','Discover live shows']
]
export function flightQuery(db,f){
  const date=flightDate(db,f)
  return {from:f.origin_id,to:f.destination_id,date,back:shift(date,3),round:false,count:1,cabin:f.cabin_class}
}

function routes(db){
  const best=new Map()
  for(const flight of db.flights){
    if(flight.cabin_class!=='Economy'||!available(db,flight,1))continue
    const key=flight.origin_id+'-'+flight.destination_id
    const previous=best.get(key)
    if(!previous||fare(flight)<fare(previous))best.set(key,flight)
  }
  return [...best.values()].map(f=>{
    const from=find(db.airports,f.origin_id),to=find(db.airports,f.destination_id)
    return {service:'Flights',symbol:'flights',name:from.city+' → '+to.city,price:fare(f),
      info:friendly(flightDate(db,f))+' · Economy',keywords:from.iata+' '+to.iata+' '+to.country,
      image:from.iata==='DEL'?['GOI','BOM','DXB','SIN'].indexOf(to.iata):-1,
      href:'#search/'+encodeURIComponent(f.id)}
  })
}

export async function loadHome(){
  const date=shift(today(),1)
  const [db,trains,events]=await Promise.allSettled([
    customer('flights'),customer('trains?date='+date),customer('events')
  ])
  const flights=db.value?routes(db.value):[]
  const rail=(trains.value||[]).filter(t=>t.runs&&t.classes.some(c=>c.remaining)).map(t=>({
    service:'Trains',symbol:'trains',name:t.origin.city+' → '+t.end.city,
    info:t.name+' · '+friendly(date),keywords:[t.number,t.end.code,t.origin.code].join(' '),
    price:100*Math.min(...t.classes.filter(c=>c.remaining).map(c=>c.fare)),
    href:'#trains/'+date+'/'+encodeURIComponent(t.end.code),image:'rail'
  }))
  const shows=(events.value||[]).filter(item=>!item.seat_map||item.occupied.length<96).map(item=>({
    service:'Events',symbol:'events',name:item.title,info:item.venue+' · '+friendly(item.date),
    price:100*item.price,href:'#events/'+encodeURIComponent(item.id),image:'show'
  }))
  const picks=flights.filter(r=>r.image>=0).sort((a,b)=>a.image-b.image)
  const featured=[picks[0],rail[0],shows[0],picks[1],...picks.slice(2),...shows.slice(1),...rail.slice(1)].filter(Boolean).slice(0,4)
  const missing=[db,trains,events].flatMap((r,i)=>r.status==='rejected'?[services[i][2]]:[])
  return {list:[...flights,...rail,...shows],featured,missing}
}

function suggestion(item){
  return `<a href="${esc(item.href)}"><span class="tile">${icon(item.symbol)}</span>
    <span>${esc(item.name)}<small>${item.service} · ${esc(item.info)}</small></span>
    <strong>${money(item.price)}</strong></a>`
}

function feature(item){
  return `<a class="pick card" href="${esc(item.href)}">
    <div class="pick-art image-${item.image}"><span>${icon(item.symbol)}${item.service}</span></div>
    <div class="pick-body"><h3>${esc(item.name)}</h3>
      <small>${esc(item.info)}</small><div>${item.symbol==='events'?'Tickets':'From'} <strong>${money(item.price)}</strong>${icon('arrow')}</div>
    </div></a>`
}

export function homepage({list,featured,missing}){
  $('#main').innerHTML=`<section class="home-sky">
    <div class="wrap">
      <h1>Your next <br><em>adventure.</em></h1>
      <p>Book flights, trains and live events in one place.</p>
      <form class="home-search" role="search">
        ${icon('search')}<input type="search" placeholder="Search a city, train or event" aria-label="Search a city, train or event" autocomplete="off" aria-controls="home-matches">
        <button aria-label="Show first match">${icon('arrow')}</button>
        <div class="card" id="home-matches" hidden></div>
      </form>
    </div>
  </section>
  <div class="wrap home-content">
    <section class="home-services card" aria-label="Book a service">${services.map(([href,symbol,title,copy])=>`
      <a href="#${href}"><span class="tile">${icon(symbol)}</span><div><h2>${title}</h2><small>${copy}</small></div>${icon('arrow')}</a>`).join('')}
    </section>
    <div class="heading"><h2>Featured trips & events</h2><a href="#bookings">My bookings ${icon('arrow')}</a></div>
    ${missing.length?`<p role="status">Couldn’t load ${missing.join(', ')}. <button class="plain" data-action="retry">Retry</button></p>`:''}
    <div class="home-picks">${featured.map(feature).join('')||'<p>Choose a service above to browse all listings.</p>'}</div>
    ${supportSection()}
  </div>`
  const form=$('.home-search'),input=$('input',form),results=$('#home-matches')
  function display(){
    const term=input.value.trim()
    const found=term?list.filter(item=>matches(term,item.name,item.info,item.service,item.keywords)):featured
    results.innerHTML=`<small>${term?'Search results':'Featured picks'} · Flights, tomorrow’s trains & upcoming events</small>`+
      (found.map(suggestion).join('')||'<p role="status">No matches. Try a different city or event.</p>')
    results.hidden=false
  }
  input.onfocus=display
  input.oninput=display
  form.onfocusout=e=>{if(!form.contains(e.relatedTarget))results.hidden=true}
  form.onkeydown=e=>{
    const links=[input,...results.querySelectorAll('a')]
    if(e.key==='Escape'){input.focus();results.hidden=true}
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      results.hidden=false
      links[(links.indexOf(e.target)+(e.key==='ArrowUp'?-1:1)+links.length)%links.length].focus()
    }
  }
  form.onsubmit=e=>{
    e.preventDefault()
    display()
    if(input.value.trim())$('a',results)?.click()
    else input.focus()
  }
}
