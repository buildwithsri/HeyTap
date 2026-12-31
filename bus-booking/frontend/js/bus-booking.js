const API = "/api/buses";
const $ = (id) => document.getElementById(id);
let currentBuses = [], selectedBus = null, selectedSeats = new Set(), pendingPayload = null;

const today = new Date();
$("journey-date").min = [today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
$("journey-date").value = $("journey-date").min;

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {headers:{"Content-Type":"application/json"}, ...options});
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.data?.message || "Something went wrong. Please try again.");
  return body.data;
}
function money(value){return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(value);}
function showError(message){alert(message);}
function hideBookingSteps(){["booking-panel","review-panel","confirmation"].forEach(id=>$(id).hidden=true);}

$("search-form").addEventListener("submit",async e=>{
  e.preventDefault(); hideBookingSteps();
  if($("source").value===$("destination").value){showError("Choose two different cities.");return;}
  const params=new URLSearchParams({from:$("source").value,to:$("destination").value,date:$("journey-date").value,type:$("bus-type").value});
  try{
    currentBuses=await api(`/search?${params}`);
    $("results-section").hidden=false;$("result-count").textContent=`${currentBuses.length} services`;
    $("bus-results").replaceChildren();
    if(!currentBuses.length){$("bus-results").textContent="No demo services found for this route. Try another route.";return;}
    currentBuses.forEach(bus=>{
      const card=document.createElement("article");card.className="bus-card";
      const op=document.createElement("div");op.className="operator-block";op.innerHTML=`<div class="operator"></div><div class="bus-type"></div>`;
      op.querySelector(".operator").textContent=bus.operator;op.querySelector(".bus-type").textContent=`${bus.type} · ★ ${bus.rating}`;
      const times=document.createElement("div");times.innerHTML='<div class="time"></div><div class="route-line"></div>';times.querySelector(".time").textContent=bus.departure;times.querySelector(".route-line").textContent=bus.from;
      const arrival=document.createElement("div");arrival.innerHTML='<div class="time"></div><div class="route-line"></div>';arrival.querySelector(".time").textContent=bus.arrival;arrival.querySelector(".route-line").textContent=`${bus.to} · ${bus.duration}`;
      const fare=document.createElement("div");fare.innerHTML='<div class="fare"></div><div class="route-line"></div>';fare.querySelector(".fare").textContent=money(bus.fare);fare.querySelector(".route-line").textContent=`${bus.available_seats} seats left`;
      const btn=document.createElement("button");btn.className="primary";btn.textContent="Select seats";btn.disabled=bus.available_seats===0;btn.addEventListener("click",()=>chooseBus(bus));
      card.append(op,times,arrival,fare,btn);$("bus-results").append(card);
    });
  }catch(err){showError(err.message);}
});

function chooseBus(bus){
  selectedBus=bus;selectedSeats.clear();hideBookingSteps();$("booking-panel").hidden=false;
  $("selected-bus-label").textContent=`${bus.operator} · ${bus.departure} – ${bus.arrival}`;
  renderSeats();
  $("booking-panel").scrollIntoView({behavior:"smooth",block:"start"});
}
function renderSeats(){
  const map=$("seat-map");map.replaceChildren();
  const occupied=selectedBus.seats-selectedBus.available_seats;
  const unavailableCount=occupied;
  for(let i=1;i<=40;i++){
    const label=`${Math.ceil(i/4)}${"ABCD"[(i-1)%4]}`;
    const btn=document.createElement("button");btn.type="button";btn.className="seat";btn.textContent=label;btn.setAttribute("aria-label",`Seat ${label}`);
    // Demo layout uses deterministic unavailable seats to illustrate occupied inventory.
    if(i<=unavailableCount){btn.classList.add("unavailable");btn.disabled=true;btn.title="Unavailable";}
    else btn.addEventListener("click",()=>{
      if(selectedSeats.has(label)){selectedSeats.delete(label);btn.classList.remove("selected");}
      else if(selectedSeats.size>=6){showError("You can select up to 6 seats.");return;}
      else{selectedSeats.add(label);btn.classList.add("selected");}
      updateFare();
    });
    map.append(btn);
  }
  updateFare();
}
function updateFare(){
  $("seat-summary").textContent=selectedSeats.size?`${selectedSeats.size} seat(s): ${[...selectedSeats].join(", ")}`:"No seats selected";
  $("total-fare").textContent=money(selectedSeats.size*selectedBus.fare);
}
$("passenger-form").addEventListener("submit",e=>{
  e.preventDefault();if(!selectedSeats.size){showError("Select at least one seat.");return;}
  pendingPayload={bus_id:selectedBus.id,journey_date:selectedBus.journey_date,seats:[...selectedSeats],
    passenger_name:$("passenger-name").value.trim(),passenger_email:$("passenger-email").value.trim(),
    passenger_phone:$("passenger-phone").value.trim()};
  const details=[["Bus",selectedBus.operator],["Route",`${selectedBus.from} → ${selectedBus.to}`],["Date",selectedBus.journey_date],
    ["Time",`${selectedBus.departure} – ${selectedBus.arrival}`],["Seats",[...selectedSeats].join(", ")],
    ["Passenger",pendingPayload.passenger_name],["Email",pendingPayload.passenger_email],["Total",money(selectedSeats.size*selectedBus.fare)]];
  $("review-details").replaceChildren();const grid=document.createElement("div");grid.className="review-grid";
  details.forEach(([k,v])=>{const item=document.createElement("div");item.className="review-item";const small=document.createElement("small");small.textContent=k;const strong=document.createElement("strong");strong.textContent=v;item.append(small,strong);grid.append(item);});
  $("review-details").append(grid);$("review-panel").hidden=false;$("review-panel").scrollIntoView({behavior:"smooth"});
});
$("edit-booking").addEventListener("click",()=>{$("review-panel").hidden=true;$("booking-panel").hidden=false;});
$("confirm-booking").addEventListener("click",async()=>{
  if(!pendingPayload)return;
  $("confirm-booking").disabled=true;
  try{
    const booking=await api("/bookings",{method:"POST",body:JSON.stringify(pendingPayload)});
    $("review-panel").hidden=true;$("confirmation").hidden=false;
    $("confirmation").replaceChildren();
    const h=document.createElement("h2");h.textContent="Booking request saved";
    const p=document.createElement("p");p.textContent=`Reference: ${booking.booking_reference}. Status: ${booking.status}. This is a demonstration request, not a confirmed operator reservation or paid ticket.`;
    $("confirmation").append(h,p);$("confirmation").scrollIntoView({behavior:"smooth"});
    $("booking-panel").hidden=true;
  }catch(err){showError(err.message);}
  finally{$("confirm-booking").disabled=false;}
});
$("lookup-form").addEventListener("submit",async e=>{
  e.preventDefault();try{
    const email=encodeURIComponent($("lookup-email").value.trim());
    const rows=await api(`/bookings?email=${email}`);const host=$("booking-history");host.replaceChildren();
    if(!rows.length){host.textContent="No bookings found for this email.";return;}
    rows.slice().reverse().forEach(b=>{
      const card=document.createElement("article");card.className="history-card";
      const info=document.createElement("div");const title=document.createElement("strong");title.textContent=`${b.source} → ${b.destination}`;
      const meta=document.createElement("p");meta.className="muted";meta.textContent=`${b.journey_date} · ${b.operator} · ${b.seats.join(", ")} · ${money(b.total_fare)} · ${b.booking_reference}`;
      info.append(title,meta);const status=document.createElement("span");status.className=`status ${b.status}`;status.textContent=b.status;card.append(info,status);
      if(b.status!=="cancelled"){const cancel=document.createElement("button");cancel.className="secondary";cancel.textContent="Cancel";cancel.addEventListener("click",async()=>{
        if(!confirm("Cancel this demonstration booking?"))return;
        try{await api(`/bookings/${encodeURIComponent(b.booking_reference)}/cancel`,{method:"POST",body:JSON.stringify({email:$("lookup-email").value.trim()})});$("lookup-form").requestSubmit();}
        catch(err){showError(err.message);}
      });card.append(cancel);}
      host.append(card);
    });
  }catch(err){showError(err.message);}
});
