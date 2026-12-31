import {$,button,dialog,field,icon,modal} from '/js/components/ui.js'
import {esc} from '/js/utils/format.js'
import {customer} from '/js/api.js'

export const examples={
  phone:'+91 00000 00000',
  email:'support@heytap.example',
  hours:'Mon–Sat, 9 am–6 pm IST',
  address:'HeyTap Demo Office, Sample Road, Kochi, Kerala'
}
const channels={
  phone:['phone','Phone'],email:['mail','Email'],hours:['audit','Support hours'],address:['pin','Office']
}
const questions=[
  ['Where can I find my tickets?',`Open <a href="#bookings">My bookings</a> to see your booking reference and status. Open a flight itinerary to print it. HeyTap is a demo, so these records aren’t valid for travel or admission.`],
  ['Why is my booking pending?','Train and event requests hold availability while an admin reviews them. Check My bookings for the latest status.'],
  ['How do I cancel a reservation?','Open My bookings. You can cancel pending train and event requests there. For flights, open the itinerary and cancel the relevant leg before departure. Cancelling applies to everyone on that reservation.'],
  ['Can I book without an account?','Yes. Guest bookings stay linked to the current browser. Sign in before booking if you want to access the same reservations on another device.'],
  ['Will I be charged?','No. All prices are examples in Indian rupees. HeyTap does not collect payments, issue real tickets or process refunds.']
]
const info={
  about:['About HeyTap',`<p>HeyTap brings flights, train journeys and live events together. Compare fares, choose seats and manage reservations from one account.</p><p>This local demo uses sample listings and prices. It has no connection to airlines, railway operators or event organisers.</p>`],
  privacy:['Privacy in this demo',`<p>HeyTap stores accounts, booking details and support requests in local files on this server. Use fictional details. Leave passwords, payment details and identity documents out of support messages.</p><p>A browser cookie keeps your session and guest history connected. Clearing cookies can remove access to guest bookings. Administrators can review reservations and messages.</p>`],
  terms:['Booking terms',`<p>This is a demonstration. Fares, availability and confirmations are simulated. No money changes hands and no reservation grants travel or event admission.</p><h3>Changes and cancellations</h3><p>Cancel an eligible flight before departure from its itinerary. Pending train or event reservations can be cancelled in My bookings. To change your plans, cancel and rebook. For other requests, use the support form.</p>`]
}

let contact={},profile
export function contactList(details=contact){
  const sample=Object.keys(channels).filter(k=>!details[k]||details[k]===examples[k])
  const all=sample.length===Object.keys(channels).length
  return `${all?'<p class="sample-label">Sample contact details</p>':''}
    <dl class="contact-details">${Object.entries(channels).map(([key,[symbol,label]])=>{
      const value=details[key]||examples[key]
      const demo=sample.includes(key)
      const href=demo?'':key==='phone'?'tel:'+value.replace(/[^+\d]/g,''):key==='email'?'mailto:'+value:''
      return `<div><dt>${icon(symbol)}${label}${demo&&!all?' (sample)':''}</dt>
        <dd>${href?`<a href="${esc(href)}">${esc(value)}</a>`:esc(value)}</dd></div>`
    }).join('')}</dl>`
}

export function supportSection(){
  return `<section class="support-area" aria-labelledby="faq-heading">
    <div class="faq" id="faq" tabindex="-1"><h2 id="faq-heading">Frequently asked questions</h2>
      ${questions.map(([question,answer])=>`<details><summary>${question}${icon('plus')}</summary><p>${answer}</p></details>`).join('')}
    </div>
    <section class="contact-box" id="contact" tabindex="-1" aria-labelledby="contact-heading">
      <h2 id="contact-heading">Contact us</h2><div class="contact-data">${contactList()}</div>
      ${button('Message support','write-support','message','light')}
    </section>
  </section>`
}

function writeSupport(){
  modal('Message support',`<p>This form saves a request in the local admin inbox. No email is sent. Use fictional contact details.</p>
    ${field('Name','name',profile?.name,'text','maxlength="80"')}
    ${field('Email','email',profile?.email,'email','maxlength="190"')}
    ${field('Topic','topic','',['Flights','Trains','Events','Account','Other'])}
    <label>How can we help?<textarea required name="message" minlength="5" maxlength="1500" rows="4" placeholder="Include your booking reference if relevant."></textarea></label>`,
    'Submit request',async data=>{
      const result=await customer('support/requests','POST',data)
      dialog.addEventListener('close',()=>{
        modal('Request saved',`<p>Your reference is <strong>${esc(result.reference)}</strong>.</p>
          <p>The request is in the local HeyTap admin inbox. No email was sent.</p>${button('Done','close')}`)
      },{once:true})
    })
}

export function supportFooter(user){
  profile=user
  const footer=$('.site-footer')
  footer.classList.add('help-footer')
  footer.innerHTML=`<div class="wrap">
    <div class="footer-columns">
      <div><a class="logo" href="#home"><img src="/assets/mark.svg" alt="">Hey<span>Tap</span></a>
        <p>Plan your journey and find your next show, all in one place.</p></div>
      <div><h3>Explore</h3><a href="#search">Flights</a><a href="#trains">Trains</a><a href="#events">Events</a></div>
      <div><h3>Manage</h3><a href="#bookings">My bookings</a><a href="#saved">Tracked fares</a>
        <button data-action="help">Booking help</button></div>
      <div><h3>HeyTap</h3><button data-info="about">About us</button>
        <button data-action="contact-us">Contact us</button><button data-action="write-support">Message support</button></div>
    </div>
    <div class="footer-base"><span>© ${new Date().getFullYear()} HeyTap · Demo only · No real tickets or payments</span>
      <button data-info="privacy">Privacy</button><button data-info="terms">Booking terms</button>
      <a href="/pages/admin/dashboard.html">Admin</a>
    </div></div>`
}

export function contactActions(){
  customer('support/contact').then(details=>{
    contact=details
    document.querySelectorAll('.contact-data').forEach(el=>el.innerHTML=contactList())
  }).catch(()=>{/* The sample contacts remain visible if the server is offline. */})
  document.addEventListener('click',e=>{
    const el=e.target.closest('button')
    if(!el)return
    const {action,info:key}=el.dataset
    if(Object.hasOwn(info,key))modal(...info[key])
    if(action==='write-support')writeSupport()
    if(action==='contact-us'){
      if($('#contact')&&!dialog.open){
        $('#contact').focus({preventScroll:true})
        $('#contact').scrollIntoView({block:'center'})
      }else modal('Contact us',`<div class="contact-data">${contactList()}</div>${button('Message support','write-support','message')}`)
    }
  })
}
