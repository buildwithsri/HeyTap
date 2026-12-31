import {$,icon,dialog,modal,button} from '../../components/ui.js'
import {esc,find} from '../../utils/format.js'
import {demo,catalogue,bookTrip} from '../../api.js'
import {home,bindHome,initialQuery} from './search.js'
import {results} from './results.js'
import {checkout} from './checkout.js'
import {trips} from './trips.js'
import {routes,setDate,pages,shift} from './planner.js'
import {saved,updateBadge} from './watches.js'

const main=$('#main')
const state={legs:[],passengers:[],selections:[]}
let db
const page=()=>location.hash.slice(1).split('/')[0]||(platform?'home':'search')
const destinations={search:'Book flights',saved:'Tracked fares',outbound:'Outbound flights',inbound:'Second flight',third:'Third flight',fourth:'Fourth flight',travellers:'Travellers',seats:'Select seats',review:'Review trip',bookings:'My bookings',trip:'Itinerary'}
const platform=$('meta[name="heytap-unified"]')?await import('/platform/js/app.js'):null
platform?.setup(destinations)
for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon))

function navigate(name){
  if(location.hash==='#'+name)render()
  else location.hash=name
}
function start(){
  state.legs=[]
  state.passengers=[]
  state.selections=[]
  state.requestId=crypto.randomUUID()
  navigate('outbound')
}
let revision=0
async function render(scroll=true,reload=true){
  const current=++revision
  try{
    if(platform){
      const view=await platform.load(page(),()=>render(false))
      if(current!==revision)return
      if(view){
        view()
        if(scroll){main.focus({preventScroll:true});window.scrollTo(0,0)}
        return
      }
    }
    if(!db||reload){
      const snapshot=await catalogue()
      if(current!==revision)return
      db=snapshot
    }
    const step=page()
    if(platform&&step==='search'&&location.hash.startsWith('#search/')){
      const id=location.hash.split('/')[1]
      const flight=db.flights.find(f=>encodeURIComponent(f.id)===id)
      if(flight)state.q=platform.flightQuery(db,flight)
      window.history.replaceState(null,'','#search')
    }
    const history=['bookings','trip'].includes(step)
    if(!history&&step!=='saved')state.q??=initialQuery(db)
    const {q,legs,passengers,selections}=state
    const required=q?routes(q).length:0
    const segments=q?.connection?2:required
    const index=pages.indexOf(step)
    if(!Object.hasOwn(destinations,step) || (index>=0&&(index>=required||index>legs.length)) ||
      (['travellers','seats','review'].includes(step)&&legs.length!==segments) ||
      (['seats','review'].includes(step)&&passengers.length!==q.count) ||
      (step==='review'&&selections.some(s=>s.length!==q.count))){
      location.replace('#search')
      return
    }
    document.title=destinations[step]+' | HeyTap'
    updateBadge(db)
    document.querySelectorAll('nav a').forEach(a=>{
      if(a.hash===(history?'#bookings':step==='saved'?'#saved':'#search'))a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    })
    if(step==='search'){
      q.connection=false
      state.legs=[]
      state.passengers=[]
      state.selections=[]
      state.requestId=crypto.randomUUID()
      main.innerHTML=home(db,q)
      bindHome(db,q,()=>render(false,false),start)
    }else if(step==='saved'){
      saved(db,({from,to,date,count,cabin})=>{
        state.q={from,to,date,count,cabin,round:false,back:shift(date,3)}
        start()
      },()=>render(false))
    }else if(history){
      trips(db,step==='trip'?location.hash.split('/')[1]:null,()=>render(false))
    }else if(index>=0){
      results(db,q,index,legs,date=>changeDay(date))
    }else{
      checkout(db,state,step,navigate)
      if(step==='review')$('[data-action=next]').onclick=confirm
    }
    if(scroll){main.focus({preventScroll:true});window.scrollTo(0,0)}
  }catch(error){
    if(current!==revision)return
    main.innerHTML=`<div class="wrap empty"><p role="alert">${esc(error.message)}</p>${button('Retry','retry')}</div>`
  }
}
function changeDay(date){
  const index=pages.indexOf(page())
  setDate(state.q,index,date)
  state.legs.splice(index)
  state.selections.splice(index)
  render(false,false)
  $('.date-strip [aria-pressed=true]')?.focus({preventScroll:true})
}
async function confirm(e){
  const submit=e.currentTarget
  if(submit.disabled)return
  submit.disabled=true
  const id=state.requestId
  try{
    await bookTrip(state)
    if(!submit.isConnected||state.requestId!==id)return
    state.requestId=crypto.randomUUID()
    state.legs=[]
    state.passengers=[]
    state.selections=[]
    location.replace('#trip/'+id)
  }catch(error){
    if(!submit.isConnected)return
    $('.error').textContent=error.message
    submit.disabled=false
  }
}
document.addEventListener('click',event=>{
  const hit=event.target.closest('[data-action]')
  if(!hit)return
  const {action,id,date}=hit.dataset
  const {q,legs,selections}=state
  switch(action){
    case 'retry':render();break
    case 'close':dialog.close();break
    case 'help':
      if(platform)return platform.help()
      modal('Flight booking help',`<h3>Finding flights</h3>
        <p>Search for a city or airport code. Try Delhi to Mumbai tomorrow for multiple departures. The demo includes selected direct routes over two weeks.</p>
        <h3>Flexible plans</h3><p>Explore everywhere compares one-way fares by destination. Use the fare calendar to find lower prices. Tracked fares shows changes in the app when you return.</p>
        <h3>Booking a trip</h3><p>Choose up to six adults and up to four consecutive flights. Allow enough time between flights. Use fictional names and select seats for each flight. No payment is taken.</p>
        <h3>Changes and cancellations</h3><p>My bookings shows trips made in this ${demo?'tab':'browser using your guest cookie'}. Cancel each flight separately before departure.</p>`)
      break
    case 'explore':q.to=id;q.round=false;start();break
    case 'day':changeDay(date);break
    case 'select':{
      state.requestId??=crypto.randomUUID()
      const index=pages.indexOf(page())
      if(index<0)return
      const ids=[id,hit.dataset.connection].filter(Boolean)
      q.connection=ids.length===2
      legs.splice(index,legs.length,...ids.map(key=>find(db.flights,key)))
      selections.splice(index,selections.length,...ids.map(()=>[]))
      navigate(index+1<routes(q).length?pages[index+1]:'travellers')
      break
    }
  }
})
window.addEventListener('hashchange',()=>render())
window.addEventListener('pageshow',e=>{if(e.persisted)render()})
render()
