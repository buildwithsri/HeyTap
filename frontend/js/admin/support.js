import {$,modal,button,toast} from '/js/components/ui.js'
import {table} from '/js/components/table.js'
import {badge,esc,matches,stamp} from '/js/utils/format.js'
import {request} from '/js/api.js'
import {examples} from '../modules/support.js'

function editContact(details,refresh){
  const input=(name,label,type,limit)=>`<label>${label}<input type="${type}" name="${name}" maxlength="${limit}" value="${esc(details[name])}" placeholder="${esc(examples[name])}"></label>`
  modal('Public contact details',`<p>Published on the homepage. Leave a field blank to display its labeled sample.</p>
    ${input('phone','Support number','tel',24)}
    ${input('email','Support email','email',190)}
    ${input('hours','Hours and time zone','text',100)}
    ${input('address','Office address','text',180)}`,'Save details',async data=>{
      await request('support/contact','PUT',data)
      await refresh()
      toast('Contact details saved')
    })
  const form=$('dialog form')
  form.addEventListener('formdata',e=>{
    for(const [key,value] of [...e.formData]){
      if(!value.trim())e.formData.delete(key)
    }
  })
}

export function renderSupport({tickets,contact},refresh){
  table({
    heading:'Support inbox',rows:tickets,placeholder:'Reference, name, email or message',
    filters:[['status','All statuses',['open','resolved']]],
    columns:['Reference','Received · IST','Name','Topic','Status','Action'],
    match:(t,f)=>(!f.status||t.status===f.status)&&matches(f.q,t.reference,t.name,t.email,t.topic,t.message),
    render:t=>[esc(t.reference),stamp(t.created_at),esc(t.name),esc(t.topic),badge(t.status),button('View','ticket:'+t.reference,'right','plain')]
  })
  if(!tickets.length)$('tbody .empty').textContent='Messages from the homepage will appear here.'
  $('.heading .actions').innerHTML=button('Edit contact details','edit-contact','edit')
  $('[data-action=edit-contact]').onclick=()=>editContact(contact,refresh)
  $('tbody').onclick=e=>{
    const ref=e.target.closest('button')?.dataset.action.split(':')[1]
    const ticket=tickets.find(t=>t.reference===ref)
    if(!ticket)return
    const status=ticket.status==='open'?'resolved':'open'
    modal(ticket.reference,`<h3>${esc(ticket.topic)}</h3><p>${esc(ticket.name)} · ${esc(ticket.email)}</p>
      <pre>${esc(ticket.message)}</pre><small>${stamp(ticket.created_at)} IST · This demo does not send email.</small>`,
      status==='resolved'?'Mark resolved':'Reopen',async()=>{
        await request('support/'+encodeURIComponent(ref),'PATCH',{status})
        await refresh()
        toast('Request '+status)
      })
  }
}
