import {$,icon,button,modal,dialog,field} from '/js/components/ui.js'
import {esc,today} from '/js/utils/format.js'
import {customer} from '/js/api.js'
import {trains,journeyDate} from './modules/trains.js'
import {events} from './modules/events.js'
import {historyView} from './modules/history.js'
import {contactActions,supportFooter} from './modules/support.js'

import {homepage,loadHome} from './modules/home.js'
export {flightQuery} from './modules/home.js'

const titles={home:'Travel and events',trains:'Book trains',events:'Discover events',bookings:'My bookings',manage:'All reservations'}
let account
export function setup(destinations){
  Object.assign(destinations,titles)
  document.body.classList.add('unified')
  const nav=$('.site-header nav')
  $('.site-header .logo').href='#home'
  nav.insertAdjacentHTML('afterbegin','<a href="#home" data-icon="dashboard">Home</a>')
  $('a[href="#saved"]',nav).innerHTML='<b>Tracked fares</b><b>Fares</b>'
  $('a[href="#bookings"]',nav).innerHTML='<b>My bookings</b><b>Bookings</b>'
  $('a[href="#search"]',nav).insertAdjacentHTML('afterend',`
    <a href="#trains" data-icon="trains">Trains</a>
    <a href="#events" data-icon="events">Events</a>`)
  $('.site-header').insertAdjacentHTML('beforeend','<button id="profile" class="secondary" disabled>Sign in</button>')
  $('#profile').onclick=()=>account.user?profile():login(false)
  contactActions()
  window.addEventListener('hashchange',()=>dialog.close())
}

function login(register){
  const submit=register?'Create account':'Sign in'
  modal(submit,`
    <p>Use one account for flights, trains and events. Guest bookings stay in this browser and are available again after sign out.</p>
    ${register?field('Full name','name','','text','autocomplete="name" maxlength="120"'):''}
    ${field('Email','email','','email','autocomplete="username"')}
    ${field(register?'Password · 8 characters minimum':'Password','password','','password',
      `minlength="8" maxlength="128" autocomplete="${register?'new':'current'}-password"`)}
    ${button(register?'Already registered? Sign in':'New to HeyTap? Create an account','switch-login','','plain')}`,
    submit,async data=>{
      await customer('account/'+(register?'register':'login'),'POST',data)
      location.reload()
    })
  $('[data-action=switch-login]').onclick=()=>login(!register)
}

function profile(){
  modal(account.user.name,`<p>${esc(account.user.email)}</p><a href="#bookings">My bookings</a>
    <a href="#saved">Tracked flight fares</a><p>Signing out returns you to this browser’s guest history.</p>`,
    'Sign out',async()=>{await customer('account/logout','POST',{});location.reload()})
  dialog.querySelectorAll('a').forEach(a=>a.onclick=()=>dialog.close())
}

export function help(){
  modal('Booking with HeyTap',`<h3>Flights</h3><p>Try Delhi to Mumbai tomorrow. Compare dates, track fares and book up to four flights for six adults.</p>
    <h3>Trains</h3><p>Choose a date and a destination from New Delhi. Select an available class and enter up to six passengers.</p>
    <h3>Events</h3><p>Choose numbered seats or general admission passes. An administrator can review train and event requests.</p>
    <h3>My bookings</h3><p>Open a flight itinerary to cancel individual flights before departure. Cancel pending train and event bookings directly from the list. Use fictional details. No money is collected.</p>
    <div class="actions">${button('Contact us','contact-us','phone','secondary')}${button('Message support','write-support','message')}</div>`)
}

export async function load(page,refresh){
  const info=await customer('account')
  if(account && account.user?.id!==info.user?.id){
    location.reload()
    return ()=>{}
  }
  if(!account)supportFooter(info.user)
  account=info
  const name=account.user?.name.split(' ')[0]
  $('#profile').innerHTML=icon('user')+'<span>'+esc(name||'Sign in')+'</span>'
  $('#profile').disabled=false
  if(!Object.hasOwn(titles,page))return
  if(page==='manage'){
    location.replace('/pages/admin/dashboard.html?view=reservations')
    return ()=>{}
  }
  const date=journeyDate()||today()
  const path=page==='trains'?'trains?date='+date:page
  const rows=page==='home'?await loadHome():await customer(path)
  return ()=>{
    document.title=titles[page]+' | HeyTap'
    for(const link of document.querySelectorAll('.site-header nav a')){
      if(link.hash==='#'+page)link.setAttribute('aria-current','page')
      else link.removeAttribute('aria-current')
    }
    if(page==='home')homepage(rows)
    else if(page==='trains')trains(rows,date,info.user)
    else if(page==='events')events(rows,info.user)
    else historyView(rows,refresh,info)
  }
}
