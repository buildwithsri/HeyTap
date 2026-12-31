import {$,field,icon,modal,toast} from '/js/components/ui.js'
import {esc,matches,money,today} from '/js/utils/format.js'
import {customer} from '/js/api.js'
import {friendly} from './trains.js'

export function events(rows,user){
  $('#main').innerHTML=`
    <section class="feature live"><div class="wrap"><small>${icon('events')} HeyTap live</small>
      <h1>Find your next show.</h1><p>Concerts, festivals and local events</p></div></section>
    <div class="wrap hub"><div class="filters card">
      <label>Search events<input type="search" placeholder="Event, venue or city"></label>
      <label>Admission<select><option value="">All tickets</option><option value="seat">Reserved seating</option>
        <option value="pass">General admission</option></select></label>
    </div><h2>Upcoming events</h2><div id="shows" class="stack" aria-live="polite"></div></div>`
  const filters=$('.hub .filters')
  filters.oninput=()=>{
    const type=$('select',filters).value
    $('#shows').innerHTML=rows.map((item,i)=>{
      if(type&&type!==(item.seat_map?'seat':'pass')||!matches($('input',filters).value,item.title,item.venue,item.tag))return ''
      const remaining=96-item.occupied.length
      return `<article class="card listing">
        <div class="calendar-block"><strong>${Number(item.date.slice(8))}</strong>${friendly(item.date).split(' ')[1]}</div>
        <div class="listing-body">
          <small>${esc(item.tag)} · ${friendly(item.date)}</small>
          <h2>${esc(item.title)}</h2><p>${icon('pin')} ${esc(item.venue)}</p>
          ${item.branch_created?`<p>${esc(item.description)}</p>`:''}
        </div>
        <div><h3>${money(item.price*100)}</h3><small>${item.seat_map?`per seat · ${remaining} left`:'per pass'}</small></div>
        <button class="primary" data-show="${i}" ${item.seat_map&&!remaining?'disabled':''}>
          ${item.seat_map?remaining?'Choose seats':'Sold out':'Get passes'} ${icon('arrow')}
        </button></article>`
    }).join('')||'<p class="empty card">No upcoming shows match this search.</p>'
  }
  const item=rows.find(row=>encodeURIComponent(row.id)===location.hash.split('/')[1])
  if(item){
    $('input',filters).value=item.title
    history.replaceState(null,'','#events')
  }
  filters.oninput()
  $('#shows').onclick=e=>{
    const choice=e.target.closest('[data-show]')
    if(choice)reserve(rows[choice.dataset.show],user)
  }
}

function map(item){
  return `<div class="stage">Stage</div><div class="auditorium" role="group" aria-label="Choose event seats">
    ${Array.from('ABCDEFGH',letter=>Array.from({length:12},(_,i)=>{
      const seat=letter+(i+1)
      return `<button type="button" data-place="${seat}" aria-pressed="false" ${item.occupied.includes(seat)?'disabled':''}>${seat}</button>`
    }).join('')).join('')}</div><small>Blue seats are selected. Grey seats are taken.</small>`
}

function reserve(item,user){
  const submissionKey=crypto.randomUUID()
  const seats=new Set()
  modal(item.title,`<p>${esc(item.venue)} · ${friendly(item.date)} · ${money(item.price*100)} ${item.seat_map?'per seat':'per pass'}</p>
    ${item.seat_map?map(item):field('Passes','quantity',1,'number','min="1" max="10"')}
    <strong id="admission" aria-live="polite"></strong>
    ${field('Attendee','travellerName',user?.name||'','text','maxlength="120"')}
    ${field('Email','email',user?.email||'','email','maxlength="190"')}
    ${field('Phone','phone','','tel','minlength="7" maxlength="30"')}
    <small>Demo request only. Use fictional details. No payment is taken.</small>`,
    'Reserve tickets',async data=>{
      if(item.seat_map&&!seats.size)throw Error('Select at least one seat.')
      const result=await customer('events/'+encodeURIComponent(item.id)+'/bookings','POST',{...data,revision:item.revision||0,seats:[...seats],submissionKey})
      location.hash='bookings'
      toast('Event requested · '+result.reference)
    })
  function total(){
    const count=item.seat_map?seats.size:Number($('dialog input[name=quantity]').value)
    $('#admission').textContent=`${count} selected · ${money(item.price*100*count)}`
  }
  if(item.seat_map)$('.auditorium').onclick=e=>{
    const place=e.target.dataset.place
    if(!place)return
    if(seats.has(place))seats.delete(place)
    else seats.add(place)
    e.target.setAttribute('aria-pressed',seats.has(place))
    total()
  }
  else $('dialog input[name=quantity]').oninput=total
  total()
}
