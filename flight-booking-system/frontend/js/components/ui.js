import {esc,title} from '../utils/format.js'
const paths={
 phone:'M7 3H4q-2 0-1 5a17 17 0 0 0 13 13q5 1 5-1v-4l-5-2-2 2q-4-2-6-6l2-2z',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7',
 message:'M4 4h16v13H9l-5 4zM8 9h8M8 12h5',

 trains:'M5 16V6q0-3 3-3h8q3 0 3 3v10q0 2-2 2H7q-2 0-2-2ZM5 11h14M8 15h.1M16 15h.1M8 18l-3 4m11-4 3 4M8 6h8',
 events:'M9 17V5l12-3v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 14a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M9 9l12-3',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-4 8-4t8 4v2Z',
 globe:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2C6 7 6 17 12 22C18 17 18 7 12 2Z',
 speed:'M3 18a10 10 0 1 1 18 0ZM12 15l5-6',
 star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
 help:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
 swap:'M3 8h18l-4-4M21 16H3l4 4',
 down:'m6 9 6 6 6-6',
 pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 bag:'M3 7h18v14H3zM9 7V3h6v4M7 7v14m10-14v14',
 dashboard:'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
 flights:'m3 4 11 3 4-4q5-3 3 3l-5 5 3 10-2 1-6-8-5 4v3l-2 1-1-4-3-2 1-1 4 1 5-6-8-4z',
 bookings:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM14 5v3m0 3v2m0 3v3',
 airports:'M9 21V11L6 4h12l-3 7v10M4 21h16M8 8h8M9 12h6M12 4V1',
 airlines:'M3 21h18M5 21V5l10-3v19m0-12h5v12M9 8h2m-2 4h2m-2 4h2',
 audit:'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v6l4 2',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 plus:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18 18 6',menu:'M3 6h18M3 12h18M3 18h18',
 download:'M12 3v12M7 10l5 5 5-5M4 15v6h16v-6',
 calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
 right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',arrow:'M3 12h18m-6-6 6 6-6 6',
 logout:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
 people:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2q0-4 8-4t8 4v2m-1-17q6 4 0 8m2 3q3 1 3 5',
 rupee:'M5 4h14M5 9h14M7 4q7 0 7 5t-8 5l8 7',
 bell:'M5 11a7 7 0 0 1 14 0l2 6H3zM10 20q2 3 4 0M12 2v2',
 edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
 check:'M4 13l5 5L20 6', report:'M3 3v18h18M8 16v-5m5 5V5m5 11V8'
}
export function icon(name){
 return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}
export const $=(s,root=document)=>root.querySelector(s)
export const button=(text,action,symbol='',cls='primary')=>`<button type="button" class="${cls}" data-action="${esc(action)}">${symbol?icon(symbol):''}${esc(text)}</button>`
export const options=(items,value)=>items.map(item=>{
 const [id,label]=Array.isArray(item)?item:[item,title(item)]
 return `<option value="${esc(id)}" ${String(id)===String(value)?'selected':''}>${esc(label)}</option>`
}).join('')
export const field=(label,name,value='',type='text',attrs='')=>`<label>${esc(label)}${Array.isArray(type)?`<select required name="${name}">${options(type,value)}</select>`:`<input required name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`}</label>`
export const dialog=$('dialog')
export function modal(heading,content,submit,callback,danger=false){
 dialog.innerHTML=`<header><h2 id="dialog-title">${esc(heading)}</h2><button class="plain" aria-label="Close" data-action="close" type="button">${icon('close')}</button></header>
 <form>${content}<p class="error" role="alert"></p>${submit?`<footer>${button('Go back','close','','secondary')}<button class="${danger?'danger':'primary'}">${esc(submit)}</button></footer>`:''}</form>`
 const form=$('form',dialog)
 form.onsubmit=async e=>{
   e.preventDefault()
   if(!callback||form.inert)return
   const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,form.elements.namedItem(k)?.type==='password'?v:v.trim()]))
   form.inert=true
   try{
     if(Object.values(data).includes('')) throw Error('Fill in all required fields.')
     await callback(data)
     dialog.close()
   }catch(error){$('.error',form).textContent=error.message}
   finally{form.inert=false}
 }
 dialog.showModal()
}
let timer
export function toast(text){
 clearTimeout(timer)
 $('#toast').textContent=text
 timer=setTimeout(()=>$('#toast').textContent='',3500)
}
