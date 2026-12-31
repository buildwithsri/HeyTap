import {field,modal,toast} from '/js/components/ui.js'
import {esc,today} from '/js/utils/format.js'
import {request} from '/js/api.js'

async function save(ctx,item,data,message){
  const path=item?ctx.view+'/inventory/'+encodeURIComponent(item.id):ctx.view
  await request(path,item?'PATCH':'POST',{...data,revision:item?.revision||0})
  await ctx.refresh()
  toast(message)
}

export function toggleSales(ctx,item){
  const label=item.paused?'Resume sales':'Pause sales'
  modal(label+'?',`<p>${esc(item.name||item.title)} · ${item.paused?'Customers will be able to book again.':'New bookings will stop. Existing reservations will stay in place.'}</p>
    ${field('Reason','reason','','text','maxlength="150"')}`,label,
    data=>save(ctx,item,{...data,paused:!item.paused},item.paused?'Sales resumed':'Sales paused'),!item.paused)
}

export function editEvent(ctx,item){
  const locked=item&&ctx.rows.some(r=>r.listing===item.id)
  const protect=locked?' readonly':''
  modal(item?'Edit event':'Publish event',`
    ${locked?'<p>This event has registrations. Its name, venue and date are fixed.</p>':''}
    ${field('Title','title',item?.title,'text','maxlength="140"'+protect)}
    ${field('Venue and city','venue',item?.venue,'text','maxlength="160"'+protect)}
    ${field('Description','description',item?.description,'text','maxlength="1000"')}
    ${field('Event date','date',item?.date||today(),'date',`min="${today()}"`+protect)}
    ${field('Price per ticket in rupees','price',item?.price,'number','min="0" max="10000000"')}
    ${item?`<p>${item.seat_map?'Reserved seating · 96 seats':'General admission'}</p>`:
      field('Admission','admission','pass',[['pass','General admission'],['seat','Reserved seats · 96']])}`,
    item?'Save changes':'Publish event',data=>save(ctx,item,{...data,price:Number(data.price),seatMap:data.admission==='seat'},
      item?'Event updated':'Event published'))
}

export function editTrain(ctx,item){
  const {options,rows}=ctx
  const locked=item&&rows.some(r=>r.listing===item.id&&['pending','confirmed'].includes(r.status))
  const protect=locked?' readonly':''
  const minutes=item?parseInt(item.duration)*60+parseInt(item.duration.split(' ')[1]):''
  modal(item?'Edit train':'Add train',`<p>${locked?'Active bookings lock the schedule. Fare changes apply to new bookings.':'Direct service from New Delhi · Times in IST'}</p>
    <div class="fields">
      ${field('Train name','name',item?.name,'text','maxlength="80"'+protect)}
      ${field('Train number','number',item?.number,'text','pattern="[0-9]{5}" inputmode="numeric" placeholder="5 digits"'+(item?' readonly':''))}
      ${locked?field('Destination','destination',item.end.city,'text','readonly'):field('Destination','destination',item?.destination,options.destinations.map(s=>[s.id,s.city+' ('+s.code+')']))}
      ${field('Departure','departure',item?.departure,'time',protect)}
      ${field('Journey duration in minutes','minutes',minutes,'number','min="1" max="4320"'+protect)}
      ${item?'':field('Travel class','code','',Object.entries(options.classes))}
    </div>
    <fieldset class="week" ${locked?'disabled':''}><legend>Operating days</legend>${options.days.map(day=>`<label><input type="checkbox" name="${day}" ${!item||item.operating_days.includes(day)?'checked':''}>${day}</label>`).join('')}</fieldset>
    ${(item?.classes||[{code:''}]).map(c=>`
      ${item?`<h3>${esc(c.name)}</h3>`:''}
      <div class="fields">
        ${field('Fare in rupees','fare'+c.code,c.fare,'number','min="1" max="100000"')}
        ${field('Seats per departure','capacity'+c.code,c.availability?.startsWith('Waitlist')?0:c.availability?.split(' ')[1],'number',
          c.availability?.startsWith('Waitlist')?'min="0" max="2000"':'min="1" max="2000"')}
      </div>`).join('')}`,
    item?'Save changes':'Publish train',data=>{
      const {name,number,departure,code}=data
      const days=locked?item.operating_days:options.days.filter(day=>data[day])
      const destination=locked?item.destination:data.destination
      const values=key=>({fare:Number(data['fare'+key]),capacity:Number(data['capacity'+key])})
      const classes=item?{classes:Object.fromEntries(item.classes.map(c=>[c.code,values(c.code)]))}:{code,...values('')}
      return save(ctx,item,{name,number,destination,departure,days,minutes:Number(data.minutes),...classes},
        item?'Train updated':'Train published')
    })
}
