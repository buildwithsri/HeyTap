import {demo,read,write,session} from './api.js'
import {$,icon,button,modal,dialog,toast,field} from './components/ui.js'
import {report} from './components/table.js'
import {esc,find,matches} from './utils/format.js'
import {dashboard,activity} from './modules/admin/flights/dashboard.js'
import {directory,editDirectory} from './modules/admin/flights/airlines.js'
import {editAirport} from './modules/admin/flights/airports.js'
import {flights,flightCSV,viewFlight,editFlight,cancelFlight} from './modules/admin/flights/flights.js'
import {bookings,booking,bookingCSV,setStatus} from './modules/admin/flights/bookings.js'
import {audit,inspect} from './modules/admin/flights/audit.js'

const unified=$('meta[name="heytap-unified"]')
const page=document.body.dataset.page
const labels={dashboard:'Dashboard',flights:'Flights',bookings:'Bookings',airports:'Airports',airlines:'Airlines',audit:'Audit log',login:'Sign in'}
const views={support:'Support',overview:'Overview',reservations:'Reservations',flights:'Flights',trains:'Trains',events:'Events'}
const sections={
 trains:{dashboard:['Dashboard','dashboard'],schedules:['Schedules','calendar'],bookings:['Train bookings','bookings'],stations:['Stations','pin'],audit:['Audit log','audit']},
 events:{dashboard:['Dashboard','dashboard'],events:['Event listings','events'],bookings:['Registrations','bookings'],venues:['Venues','pin'],audit:['Audit log','audit']}
}
const params=new URLSearchParams(location.search)
const path=location.pathname.match(/\/pages\/admin\/(trains|events)\/([a-z]+)\.html$/)
const requested=path?.[1]||params.get('view')
const view=unified&&page==='dashboard'?(Object.hasOwn(views,requested)?requested:'overview'):null
const section=path?.[2]||'dashboard'
const platform=view&&view!=='flights'
const root=new URL('../',import.meta.url)
const url=p=>new URL('pages/admin/'+(['dashboard','login'].includes(p)?'':'flights/')+p+'.html',root).href
function home(key,tool='dashboard'){
 if(Object.hasOwn(sections,key)){
  const target=Object.hasOwn(sections[key],tool)?tool:'dashboard'
  return new URL('pages/admin/'+key+'/'+target+'.html',root).href
 }
 return url('dashboard')+(key==='overview'?'':'?view='+key)
}
function platformNav(){
 const link=(key,symbol=key)=>`<a href="${home(key)}" ${view===key&&section==='dashboard'?'aria-current="page"':''}>${icon(symbol)}${views[key]}</a>`
 let tools=''
 if(!platform)tools=`<small>Flight tools</small>${nav(['flights','bookings','airports','airlines','audit'])}`
 if(sections[view]){
  tools=`<small>${view==='trains'?'Train':'Event'} tools</small>`+Object.entries(sections[view]).slice(1).map(([key,[label,symbol]])=>
    `<a href="${home(view,key)}" ${section===key?'aria-current="page"':''}>${icon(symbol)}${label}</a>`).join('')
 }
 return `<nav aria-label="Administration"><small>Workspace</small>${link('overview','dashboard')}${link('reservations','bookings')}${link('support','help')}
 <small>Services</small>${link('flights')}${link('trains')}${link('events')}${tools}
 <small>HeyTap</small><a href="/">${icon('user')}Customer site</a></nav>`
}
const pageTitle=sections[view]?views[view]+' · '+sections[view][section][0]:views[view]||labels[page]
if(unified){
 document.body.classList.add('admin-platform')
 labels.flights='Schedules'
 labels.bookings='Flight bookings'
}
const logo=`<a class="logo" href="${url('dashboard')}"><img src="${new URL('assets/mark.svg',root)}" alt="">Hey<span>Tap</span></a>`
const nav=keys=>keys.map(k=>`<a href="${url(k)}" ${page===k?'aria-current="page"':''}>${icon(k)}${labels[k]}</a>`).join('')
const main=$('#main')
let db
document.title=pageTitle+(unified?' | HeyTap Admin':' | HeyTap Flights')
function shell(){
 $('#shell').innerHTML=`<aside id="sidebar">${logo}
 ${unified?platformNav():`<nav aria-label="Flight administration"><small>Workspace</small>${nav(['dashboard','flights','bookings'])}
 <small>Directory</small>${nav(['airports','airlines'])}
 <small>System</small>${nav(['audit'])}</nav>`}
 <div class="account"><span class="avatar">AD</span><div>Admin<small>${demo?'Demo account':'Administrator'}</small></div><button aria-label="Sign out" data-action="logout" class="plain">${icon('logout')}</button></div>
 </aside><button id="shade" aria-label="Close menu" data-action="menu"></button>
 <header class="top"><button class="plain mobile" data-action="menu" aria-label="Menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
 <div class="crumb">${unified?'HeyTap admin':'Flight admin'} ${icon('right')} <strong>${pageTitle}</strong></div>
 ${platform?`<a class="finder" href="${sections[view]?home(view,'bookings'):home('reservations')}#search" aria-label="Search reservations">${icon('search')}<span>Search reservations</span><kbd>Ctrl K</kbd></a>
 <span class="demo">Demo data</span><button class="plain" data-action="refresh" aria-label="Refresh data" title="Refresh data">${icon('audit')}</button>`:` <button class="finder" data-action="search" aria-label="Search flights and bookings">${icon('search')}<span>Search flights, bookings…</span><kbd>Ctrl K</kbd></button>
 <span class="demo">Demo data</span>
 <button data-action="activity" class="plain" aria-label="Recent activity">${icon('bell')}</button>`}</header>`
}
function login(){
 const setup=!demo&&Boolean($('meta[name="admin-setup"]'))
 document.body.classList.add('login')
 main.innerHTML=`<section class="card">${logo}<h1>Admin sign in</h1>
 <form>${demo?'<p>Explore flight administration with sample data. Changes stay in this tab.</p>':field('Email','email','','email','autocomplete="username"')+field(setup?'New password · 12 characters minimum':'Password','password','','password',setup?'minlength="12" autocomplete="new-password"':'autocomplete="current-password"')}
 <p role="alert" class="error"></p><button class="primary">${demo?'Open demo dashboard':setup?'Create local admin':'Sign in'}${icon('arrow')}</button></form></section>`
 if(setup)$('h1').textContent=unified?'Set up HeyTap admin':'Set up flight admin'
 $('form').onsubmit=async e=>{
  e.preventDefault()
  const submit=e.submitter
  submit.disabled=true
  try{
   await session(setup?'setup':'login',demo?{}:Object.fromEntries(new FormData(e.target)))
   location.replace(unified&&Object.hasOwn(views,requested)?home(requested,params.get('section')):url('dashboard'))
  }catch(error){$('.error').textContent=error.message;submit.disabled=false}
 }
}
async function load(initial=Object.fromEntries(new URLSearchParams(location.search)),updated){
 main.innerHTML='<p role="status">Loading '+pageTitle+'…</p>'
 try{
  if(platform){
   const {renderAdmin}=await import('/platform/js/admin/index.js')
   return await renderAdmin(view,initial,home,()=>load(),section)
  }
  db=updated||await read()
  if(page==='dashboard')dashboard(db,url)
  else if(page==='flights')flights(db,initial)
  else if(page==='bookings')bookings(db,initial)
  else if(page==='audit')audit(db,initial)
  else directory(db,page,initial)
 }catch(error){
  main.innerHTML=`<section class="card empty" role="alert"><p>Unable to load ${labels[page]}. ${esc(error.message)}</p>${button('Retry','retry')}</section>`
 }
}
async function save(key,id,data){
 const updated=await write(key,id,data)
 const form=$('.toolbar')
 const initial=form?{...Object.fromEntries(new FormData(form)),page:form.dataset.page}:{}
 await load(initial,updated)
 toast(demo?'Demo changes saved in this tab':'Changes saved')
}
function search(){
 modal('Search flight admin','<label>Flight, city, passenger, booking or code<input type="search" autofocus></label><div id="results"></div>')
 const input=$('dialog input')
 input.oninput=()=>{
  const results=[]
  for(const key of ['flights','bookings','airlines','airports']){
   const term=input.value.trim()
   if(!term){results.push(`<a href="${url(key)}">${icon(key)}${labels[key]}</a>`);continue}
   const rows=db[key].map(r=>{
     if(key==='flights')return [r.flight_no,find(db.airports,r.origin_id).city,find(db.airports,r.destination_id).city,r.departure_at.slice(0,10)]
     if(key==='bookings')return [r.reference,...r.passengers.map(p=>p.name||p),find(db.flights,r.flight_id).flight_no]
     return [r.code||r.iata,r.name,r.city]
   }).filter(values=>matches(term,...values))
   for(const row of rows.slice(0,3))results.push(`<a href="${url(key)}?q=${encodeURIComponent(row[0])}">${icon(key)}${esc(row.filter(Boolean).join(' · '))}</a>`)
  }
  $('#results').innerHTML=results.join('')||'<p>No matches found.</p>'
 }
 input.oninput()
}
function menu(open){
 document.body.classList.toggle('open',open)
 $('.mobile').setAttribute('aria-expanded',open)
 if(open)$('#sidebar a').focus()
 else $('.mobile').focus()
}
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-action]')
 if(!trigger)return
 const [action,id,state]=trigger.dataset.action.split(':')
 if(action==='menu')return menu(!document.body.classList.contains('open'))
 if(action==='close')return dialog.close()
 if(action==='retry'||action==='refresh')return load()
 if(action==='logout')return modal('Sign out?','<p>End this admin session.</p>','Sign out',async()=>{
  await session('logout',{})
  location.replace(url('login'))
 })
 if(!db)return
 switch(action){
 case 'activity':modal('Recent activity',activity(db.audit)+`<a href="${url('audit')}">View audit log</a>`);break
 case 'search':search();break
 case 'report':report([flightCSV(db,db.flights),...bookingCSV(db,db.bookings)]);break
 case 'viewflight':viewFlight(db,find(db.flights,id));break
 case 'add':
 case 'edit':{
  const key=page==='dashboard'?'flights':page
  const row=id?find(db[key],id):{}
  if(key==='flights')editFlight(db,row,save)
  else if(key==='airports')editAirport(db,row,save)
  else editDirectory(db,key,row,save)
  break
 }
 case 'cancel':cancelFlight(find(db.flights,id),save);break
 case 'booking':booking(db,find(db.bookings,id));break
 case 'status':setStatus(find(db.bookings,id),state,save);break
 case 'audit':inspect(find(db.audit,id));break
 }
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!dialog.open&&document.body.classList.contains('open'))menu(false)
 if((e.ctrlKey||e.metaKey)&&e.key==='k'&&(platform||db)&&!dialog.open){e.preventDefault();if(platform)$('.finder').click();else search()}
})
if(page==='login')login()
else {
 shell()
 try {
  if(demo&&sessionStorage.getItem('ht.preview.logout')==='true')location.replace(url('login'))
  else load()
 } catch {load()}
}
window.addEventListener('pageshow',event=>{if(event.persisted) location.reload()})
