// Set via server-rendered metadata when integrating the Flask module.
export const demo = document.querySelector('meta[name="flight-mode"]')?.content !== 'api'
const base='/api/admin/'
let csrf=document.querySelector('meta[name="csrf-token"]')?.content
export async function request(path,method='GET',body,prefix=base,refresh=true){
  const headers={Accept:'application/json'}
  if(method!=='GET'){
    if(!csrf) throw Error('Missing CSRF token. Reload the page.')
    headers['X-CSRF-Token']=csrf
    headers['Content-Type']='application/json'
  }
  const response=await fetch(prefix+path,{method,headers,body:JSON.stringify(body),cache:'no-store'})
  if(prefix===base && response.status===401 && path!=='login') location.replace(new URL('../pages/admin/login.html',import.meta.url))
  const result=await response.json()
  // Another tab can rotate the CSRF token on sign-in. Only retry a request
  // that the server explicitly rejected before processing the write.
  if(document.querySelector('meta[name="heytap-unified"]') && result.error?.code==='csrf'){
    throw Error('Your session changed. Reload before continuing.')
  }
  if(refresh&&response.status===403&&result.error?.code==='csrf'){
    await request('session','GET',undefined,'/api/',false)
    return request(path,method,body,prefix,false)
  }
  if(!response.ok||!result.ok) throw Error(result.error?.message||'Request failed.')
  csrf=result.data?.csrf_token||csrf
  return result.data
}
export async function read(){
  if(demo) return (await import('./modules/flights/demo.js')).load()
  const keys=['flights','airports','airlines','bookings','audit']
  return Object.fromEntries(await Promise.all(keys.map(async k=>[k,await request(k)])))
}
export async function write(resource,id,data){
  if(demo) return (await import('./modules/flights/demo.js')).change(resource,id,data)
  const path=resource+(id?'/'+encodeURIComponent(id):'')+(resource==='bookings'?'/status':'')
  await request(path,id?'PATCH':'POST',data)
}
export const session=(action,data)=>demo?sessionStorage.setItem('ht.preview.logout',String(action==='logout')):request(action,'POST',data)
export const exportURL=(name,filters)=>base+'export/'+name+'.csv?'+new URLSearchParams(filters)

export const customer=(path,method,data)=>request(path,method,data,'/api/')
export async function catalogue(){
  if(!demo)return customer('flights')
  const fixtures=await import('./modules/flights/demo.js')
  const db=fixtures.load()
  return {...db,mine:fixtures.myBookings(db)}
}
export async function bookTrip(state){
  if(demo)return (await import('./modules/flights/demo.js')).reserve(state)
  const legs=state.legs.map((f,i)=>({
    flight_id:f.id,departure_at:f.departure_at,arrival_at:f.arrival_at,
    origin_id:f.origin_id,destination_id:f.destination_id,cabin_class:f.cabin_class,
    airline_id:f.airline_id,flight_no:f.flight_no,seats:state.selections[i],fare:f.base_fare+f.taxes
  }))
  const trip_type=state.q.connection?'connection':state.q.multi?'multi_city':state.q.round?'round_trip':'one_way'
  return customer('flight-bookings','POST',{legs,passengers:state.passengers,request_id:state.requestId,trip_type})
}
export async function trackFare(query){
  if(demo)return (await import('./modules/flights/demo.js')).changeWatch(query)
  return customer('fare-watches','POST',query)
}
export async function untrackFare(id){
  if(demo)return (await import('./modules/flights/demo.js')).changeWatch(null,id)
  return customer('fare-watches/'+encodeURIComponent(id),'DELETE')
}
export async function cancelTrip(reference,reason){
  if(demo)return (await import('./modules/flights/demo.js')).cancel(reference,reason)
  return customer('flight-bookings/'+encodeURIComponent(reference)+'/cancel','PATCH',{reason})
}
