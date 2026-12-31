import {$,button,dialog,field,icon,modal,options,toast} from '/js/components/ui.js'
import {esc,money,today} from '/js/utils/format.js'
import {customer} from '/js/api.js'
import {shift} from '/js/modules/flights/planner.js'

let destination='',sort='departure'
export function journeyDate(){
  const date=location.hash.split('/')[1]||''
  return /^\d{4}-\d{2}-\d{2}$/.test(date)&&date>=today()?date:shift(today(),1)
}
const duration=t=>parseInt(t.duration)*60+parseInt(t.duration.split(' ')[1])
const lowest=t=>Math.min(...t.classes.filter(c=>c.remaining).map(c=>c.fare))
function arrivalOffset(train){
  const [hours,minutes]=train.departure.split(':').map(Number)
  const nights=Math.floor((hours*60+minutes+duration(train))/1440)
  return nights?'<sup>+'+nights+'</sup>':''
}

export function trains(rows,date,user){
  const code=location.hash.split('/')[2]
  if(code&&rows.some(t=>t.end.code===code)){
    destination=code
    history.replaceState(null,'','#trains/'+date)
  }
  const cities=[...new Map(rows.map(t=>[t.end.code,[t.end.code,t.end.city+' ('+t.end.code+')']])).values()]
  $('#main').innerHTML=`
    <section class="feature rail"><div class="wrap"><small>${icon('trains')} Indian rail journeys</small>
    <h1>All aboard.</h1><p>Direct trains from New Delhi</p></div></section>
    <div class="wrap hub">
      <form class="card filters rail-search">
        <label>From<input readonly value="New Delhi (NDLS)"></label>
        <label>To<select name="to">${options([['','All destinations'],...cities],destination)}</select></label>
        ${field('Departure','date',date,'date',`min="${today()}"`)}
        <button class="primary">${icon('search')}Search trains</button>
      </form>
      <div class="heading"><h2 id="rail-count" aria-live="polite"></h2>
      <label>Sort by<select id="rail-sort">${options([['departure','Departure time'],['fare','Lowest fare'],['duration','Shortest journey']],sort)}</select></label></div>
      <div class="stack" id="rail-list"></div>
    </div>`
  const form=$('.rail-search')
  function search(){
    destination=form.elements.to.value
    if(form.elements.date.value!==date){
      location.hash='trains/'+form.elements.date.value
      return
    }
    draw()
  }
  form.onsubmit=e=>{e.preventDefault();search();$('#rail-count').scrollIntoView({block:'nearest'})}
  form.elements.to.onchange=search
  form.elements.date.onchange=()=>{if(form.checkValidity())search()}
  $('#rail-sort').onchange=e=>{sort=e.target.value;draw()}
  function draw(){
    const matches=rows.filter(t=>!destination||t.end.code===destination)
    matches.sort((a,b)=>Number(b.runs)-Number(a.runs)||(sort==='fare'?lowest(a)-lowest(b):
      sort==='duration'?duration(a)-duration(b):a.departure.localeCompare(b.departure)))
    const count=matches.filter(t=>t.runs).length
    $('#rail-count').textContent=`${count} train${count===1?'':'s'} running · ${friendly(date)}`
    $('#rail-list').innerHTML=matches.map((t,i)=>`
      <article class="card rail-card">
        <div class="rail-name"><small>${icon('trains')} ${esc(t.number)} · ${t.operating_days.length===7?'Daily':esc(t.operating_days.join(', '))}</small>
          <h3>${esc(t.name)}</h3></div>
        <div class="rail-times">
          <div><strong>${t.departure}</strong><small>${esc(t.origin.city)}</small></div>
          <span>${esc(t.duration)}<i></i></span>
          <div><strong>${t.arrival}${arrivalOffset(t)}</strong>
          <small>${esc(t.end.city)}</small></div>
        </div>
        ${t.runs?`<div class="cabins">${t.classes.map((c,j)=>`
          <button data-train="${i}" data-class="${j}" ${c.remaining?'':'disabled'} title="${esc(c.name)}">
            <span>${esc(c.code)} · ${money(c.fare*100)}</span><small>${c.remaining?c.remaining+' left':'Unavailable'}</small>
          </button>`).join('')}</div>`:'<p>No departure on this date. Try a different day.</p>'}
      </article>`).join('')
    $('#rail-list').onclick=e=>{
      const choice=e.target.closest('[data-train]')
      if(!choice)return
      const t=matches[choice.dataset.train]
      reserve(t,t.classes[choice.dataset.class],date,user)
    }
  }
  draw()
}

export const friendly=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})

function reserve(train,cabin,date,user){
  const submissionKey=crypto.randomUUID()
  const max=Math.min(6,cabin.remaining)
  const passenger=i=>`<section class="guest-fields"><h3>Passenger ${i+1}</h3>
    ${field('Name','name'+i,i?'':user?.name||'','text','minlength="2" maxlength="80"')}
    ${field('Age','age'+i,'','number','min="1" max="120"')}
    ${field('Gender','gender'+i,'',[['','Choose'],'Male','Female','Other'])}
    ${field('Berth preference','berth'+i,'',['No Preference','Lower','Middle','Upper','Side Lower','Side Upper'])}</section>`
  modal(train.name,`<p>${esc(train.origin.city)} → ${esc(train.end.city)} · ${friendly(date)} · ${train.departure}<br>${esc(cabin.name)} · ${money(cabin.fare*100)} per passenger</p>
    ${field('Passengers','count',1,Array.from({length:max},(_,i)=>[i+1,i+1]))}
    <div id="passengers" class="stack">${passenger(0)}</div>
    <strong id="rail-total"></strong><small>Demo request only. Use fictional details. No payment is taken.</small>`,
    'Reserve train',async data=>{
      const passengers=Array.from({length:Number(data.count)},(_,i)=>({
        name:data['name'+i],age:data['age'+i],gender:data['gender'+i],berth_preference:data['berth'+i]
      }))
      const response=await customer('trains/'+encodeURIComponent(train.id)+'/bookings','POST',{
        revision:train.revision||0,journey_date:date,selected_class:cabin.name,passengers,submissionKey
      })
      location.hash='bookings'
      toast('Train requested · '+response.reference)
    })
  const count=$('[name=count]',dialog)
  count.onchange=()=>{
    const list=$('#passengers')
    while(list.children.length<count.value)list.insertAdjacentHTML('beforeend',passenger(list.children.length))
    while(list.children.length>count.value)list.lastElementChild.remove()
    $('#rail-total').textContent='Total · '+money(cabin.fare*100*count.value)
  }
  count.onchange()
}
