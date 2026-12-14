import {firebaseConfig} from "./firebase-config.js";
import {gameSchedule} from "./games.js?v=19";

const TZ="America/New_York";
const SATURDAY_START=9; // Saturday full-day opening hour, adjustable
const END_HOUR=21;
const SEASON_START="2026-12-14"; // First practice week
const BOOKING_START="2026-12-12"; // Early Saturday access approved by coordinator
const WEDDING_DATES=new Set(["2026-12-30","2026-12-31"]);
const MAKEUP_SUNDAY="2027-01-03";
const MAKEUP_START=12, MAKEUP_END=17; // Provisional afternoon hours; coordinator can confirm.
const GAME_START="2027-01-09"; // First Saturday games
const SEASON_END="2027-03-07"; // Celebration date
const weekdays=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const names=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const format=(date, opts)=>new Intl.DateTimeFormat("en-US",opts).format(date);
const pad=n=>String(n).padStart(2,"0");
const dateKey=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parseKey=k=>new Date(Number(k.slice(0,4)),Number(k.slice(5,7))-1,Number(k.slice(8,10)));
const dateAdd=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
function easternToday(){const p=new Intl.DateTimeFormat("en-US",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const v=Object.fromEntries(p.map(x=>[x.type,x.value]));return parseKey(v.year+"-"+v.month+"-"+v.day)}
let today=easternToday();
function easternHour(){const parts=new Intl.DateTimeFormat("en-US",{timeZone:TZ,hour:"numeric",minute:"numeric",hourCycle:"h23"}).formatToParts(new Date());return Number(parts.find(p=>p.type==="hour").value)+Number(parts.find(p=>p.type==="minute").value)/60}
const isPast=(d,h)=>dateKey(d)<dateKey(easternToday())||(dateKey(d)===dateKey(easternToday())&&h<=easternHour());
let selected=today<parseKey(BOOKING_START)?parseKey(BOOKING_START):today>parseKey(SEASON_END)?parseKey(SEASON_END):today;
let session=null, auth=null, db=null, api=null, unsubscribe=null;
let bookings=new Map(),holds=new Map(), coaches=new Map(), admins=new Map();
let activeSlot=null, slotFilter="open", adminSlot=null, bookingNotice="";
let currentView="home", adminList=new Map(), adminUnsub=null, adminListFresh=false, adminFilter="all", adminError="", adminNotice="", accountBusy=false, adminBusy=new Set();
const adminVerified=()=>navigator.onLine&&connected&&authKnown&&roleReady.admin&&isAdmin();
const coachStatus=r=>r.active===true?"approved":r.reviewed===false?"pending":"disabled";
let connected=false, authKnown=false, roleReady={coach:false,admin:false}, live={slots:false,holds:false,rules:false}, dataListeners=[], serviceError="", busy=false;
let dataErrors={}, dataGeneration=0;
const checkNames={slots:"reservations",holds:"weekly holds",rules:"published security rules"};
const liveReady=()=>navigator.onLine&&connected&&isCoach()&&roleReady.coach&&roleReady.admin&&live.slots&&live.holds&&live.rules;
const canWrite=()=>liveReady()&&!busy&&navigator.onLine;
const el=id=>document.getElementById(id);
const ready=!!firebaseConfig && typeof firebaseConfig.apiKey==="string" && !!firebaseConfig.projectId;
const inputValue=id=>el(id).value.trim();
const keySlot=(d,h)=>dateKey(d)+"_"+pad(h);
const labelHour=h=>((h+11)%12+1)+(h<12?" AM":" PM");
const timeLabel=h=>labelHour(h)+" – "+labelHour(h+1);
const isAdmin=()=>session&&admins.get(session.uid)?.active===true;
const isCoach=()=>session&&(isAdmin()||coaches.get(session.uid)?.active===true);
function setStatus(msg){el("system-status").textContent=msg}
const practiceRows=[[2,17,"Gym 1","K4-K5","Broncos"],[2,17,"Gym 2","K4-K5","Chanticleers"],[2,18,"Gym 1","3rd-4th","Gators"],[2,18,"Gym 2","3rd-4th","Golden Eagles"],[2,19,"Gym 1","5th-8th","Minutemen"],[2,19,"Gym 2","5th-8th","Sooners"],[3,17,"Gym 1","K4-K5","Hokies"],[4,17,"Gym 2","K4-K5","Mountaineers"],[4,18,"Gym 1","1st-2nd","Red Raiders"],[4,18,"Gym 2","1st-2nd","Golden Bears"],[4,19,"Gym 1","3rd-4th","Buffaloes"],[4,19,"Gym 2","3rd-4th","Pirates"],[5,17,"Gym 1","1st-2nd","Golden Hurricane"],[5,17,"Gym 2","1st-2nd","Tar Heels"],[5,18,"Gym 1","3rd-4th","Trojans"],[5,18,"Gym 2","3rd-4th","Beavers"],[5,19,"Gym 1","5th-8th","Sycamores"],[5,19,"Gym 2","5th-8th","Wolfpack"],[2,18,"Lobby","1st-2nd","Rejoice"],[4,18.5,"Lobby","3rd-4th","Victory"],[5,18,"Lobby","1st-2nd","Excite"],[5,18.25,"Lobby 2","K4-K5","Energy"],[5,19,"Lobby","5th-8th","Impact"]];
const publishedPracticesFor=d=>dateKey(d)>="2026-12-15"&&dateKey(d)<="2027-03-05"?practiceRows.filter(p=>p[0]===d.getDay()):[];
const practicesFor=d=>WEDDING_DATES.has(dateKey(d))?[]:publishedPracticesFor(d);
function exactTime(h){return ((Math.floor(h)+11)%12+1)+":"+pad(Math.round((h%1)*60))+(h<12?" AM":" PM")}
function slotInfo(d,h){
 const date=dateKey(d),id=keySlot(d,h),weekday=d.getDay();
 if(date>=GAME_START&&date<=SEASON_END&&weekday===6)return {type:"blocked",title:"Game day",detail:"Saturday gym reserved for Upward games",fixed:true};
 if(date<BOOKING_START||date>SEASON_END)return {type:"blocked",title:"Outside season",detail:"Bookings are not open for this date",fixed:true};
 if(WEDDING_DATES.has(date))return {type:"blocked",title:"Wedding closure",detail:"Practice must be rescheduled",fixed:true};
 const assigned=practicesFor(d).filter(p=>p[1]===h&&p[2].startsWith("Gym"));
 if(assigned.length)return {type:"blocked",title:"Scheduled practice",detail:assigned.map(p=>p[4]+" ("+p[2]+", "+p[3]+")").join(" · "),fixed:true,practice:true};
 const confirmedOpen=(date>=SEASON_START&&weekday===1&&h===17)||(date>=SEASON_START&&weekday===3&&(h===18||h===19))||(weekday===6&&date<GAME_START&&h>=SATURDAY_START&&h<END_HOUR)||(date===MAKEUP_SUNDAY&&h>=MAKEUP_START&&h<MAKEUP_END);
 if(!confirmedOpen)return {type:"blocked",title:weekday===0||weekday===6||(weekday===3&&h===20)?"Unavailable":"Occupied",detail:weekday===0||weekday===6||(weekday===3&&h===20)?"Pending schedule confirmation":"Scheduled practice",fixed:true};
 if(!liveReady())return {type:"unverified",title:"Booking not verified",detail:session?"Checking live reservations":"Sign in to reserve this time",fixed:true};
 const specific=bookings.get(id);
 if(specific)return {type:specific.kind==="block"?"blocked":"reserved",title:specific.kind==="block"?"Unavailable":specific.team||"Reserved",detail:specific.kind==="block"?(specific.reason||"Blocked by coordinator"):(specific.coach||"Coach"),id,record:specific};
 const weekly=holds.get(weekday+"_"+pad(h));
 if(weekly?.active)return {type:"blocked",title:weekly.team||"Scheduled practice",detail:weekly.coach||"Recurring practice",weekly:true};
 if(isPast(d,h))return {type:"blocked",title:"Past time",detail:"This time has already started or passed",fixed:true};
 return {type:"open",title:"Available",detail:"Open for a one-hour reservation · shared gym slot"};
}
function daySlots(d){const makeup=dateKey(d)===MAKEUP_SUNDAY;const start=makeup?MAKEUP_START:d.getDay()===6?SATURDAY_START:17,end=makeup?MAKEUP_END:END_HOUR;return Array.from({length:end-start},(_,i)=>{const h=start+i;return {h,slot:slotInfo(d,h)}})}
function selectDate(d){if(dateKey(d)<BOOKING_START||dateKey(d)>SEASON_END)return;selected=d;bookingNotice="";render()}
function render(){
 const start=dateAdd(selected,-selected.getDay()),end=dateAdd(start,6);
 el("week-label").textContent=format(start,{month:"short",day:"numeric"})+" – "+format(end,{month:"short",day:"numeric",year:"numeric"});
 el("days").replaceChildren();
 for(let i=0;i<7;i++){const d=dateAdd(start,i),button=document.createElement("button");button.className="day"+(dateKey(d)===dateKey(selected)?" active":"")+(dateKey(d)===dateKey(today)?" today":"");button.innerHTML="<span>"+weekdays[i]+"</span><b>"+d.getDate()+"</b>";const available=daySlots(d).filter(x=>x.slot.type==="open").length;const candidate=daySlots(d).filter(x=>x.slot.type==="unverified").length;const label=available?String(available):WEDDING_DATES.has(dateKey(d))?"Closed":candidate?"…":d.getDay()===6&&dateKey(d)>=GAME_START&&dateKey(d)<=SEASON_END?"Games":"—";const count=document.createElement("small");count.textContent=label;count.className=available?"day-open":"";button.append(count);button.disabled=dateKey(d)<BOOKING_START||dateKey(d)>SEASON_END;button.setAttribute("aria-pressed",String(dateKey(d)===dateKey(selected)));button.setAttribute("aria-label",names[i]+", "+format(d,{month:"long",day:"numeric"})+", "+(available?available+" open hours":label));button.onclick=()=>selectDate(d);el("days").append(button)}
 el("slots").replaceChildren();
 const all=daySlots(selected),openCount=all.filter(x=>x.slot.type==="open").length;
 el("selected-date").textContent=format(selected,{weekday:"long",month:"long",day:"numeric"});
 el("date-picker").value=dateKey(selected);el("previous-week").disabled=dateKey(start)<=BOOKING_START;el("next-week").disabled=dateKey(dateAdd(start,7))>SEASON_END;
 el("day-summary").textContent=WEDDING_DATES.has(dateKey(selected))?"Wedding closure · practices need rescheduling":selected.getDay()===6&&dateKey(selected)>=GAME_START?"Game day · no practice reservations":!liveReady()?"Checking availability…":openCount+" "+(openCount===1?"time":"times")+" available";
 el("booking-feedback").textContent=bookingNotice;
 const shown=all.filter(({slot})=>slotFilter==="all"||slot.type==="open");
 if(!shown.length){const empty=document.createElement("p");empty.className="slot-empty";empty.textContent=WEDDING_DATES.has(dateKey(selected))?"Gym closed for a wedding. Choose another date.":selected.getDay()===6&&dateKey(selected)>=GAME_START?"Reserved for games. Choose another date.":!liveReady()?"Availability is not confirmed yet. No bookings can be made.":"No available times. Try another day or tap Next available time.";el("slots").append(empty)}
 for(const {h:hour,slot} of shown){
   const line=document.createElement("div");line.className="slot";
   const meta=document.createElement("div"),heading=document.createElement("strong"),detail=document.createElement("small");
   heading.textContent=timeLabel(hour);detail.textContent=slot.type==="open"?"Shared gym · 60 minutes":slot.practice?slot.detail:slot.title+" · "+slot.detail;meta.append(heading,detail);
   const actions=document.createElement("div");actions.className="slot-actions";
   const status=document.createElement("span");status.className="status "+(slot.type==="open"?"open":slot.type==="reserved"||slot.practice?"taken":"closed");status.textContent=slot.type==="open"?"OPEN":slot.type==="reserved"?"RESERVED":slot.type==="unverified"?"CHECK STATUS":slot.practice?"PRACTICE":slot.title==="Game day"?"GAME DAY":slot.title==="Wedding closure"?"CLOSED":slot.title==="Occupied"?"OCCUPIED":"UNAVAILABLE";if(slot.type!=="open"||!canWrite())actions.append(status);
   if(canWrite() && slot.type==="open"){
      const b=document.createElement("button");b.className="btn primary";b.textContent="Reserve";b.onclick=()=>showReservation(selected,hour);actions.append(b);
   }
   if(canWrite() && isAdmin() && !slot.fixed){
      const b=document.createElement("button");b.className="btn secondary";b.textContent=slot.type==="open"?"Block":slot.record?"Remove":"Remove hold";b.onclick=()=>adminAction(selected,hour,slot);actions.append(b);
   }else if(canWrite() && slot.record?.uid===session?.uid && slot.type==="reserved"){
      const b=document.createElement("button");b.className="btn secondary";b.textContent="Cancel";b.onclick=()=>cancelBooking(selected,hour,slot.record);actions.append(b);
   }
   line.append(meta,actions);el("slots").append(line);
 }
 let schedule=document.getElementById("season-practices");
 if(!schedule)return;
 schedule.replaceChildren();

 for(const sport of ["Basketball","Cheerleading"]){
 const title=document.createElement("h3");title.textContent=sport;schedule.append(title);
 const closure=WEDDING_DATES.has(dateKey(selected));
 const rows=publishedPracticesFor(selected).filter(p=>p[2].startsWith("Gym")===(sport==="Basketball"));
 if(!rows.length){const empty=document.createElement("p");empty.textContent="No scheduled practices";schedule.append(empty)}
 for(const p of rows){const item=document.createElement("div");item.className="slot";const body=document.createElement("div"),name=document.createElement("strong"),detail=document.createElement("small");name.textContent=p[4];detail.textContent=closure?"Reschedule required · wedding closure":exactTime(p[1])+" – "+exactTime(p[1]+1)+" · "+p[2]+" · "+p[3];body.append(name,detail);item.append(body);schedule.append(item)}
 }
 const dailyGames=gameSchedule.filter(g=>g.date===dateKey(selected));if(dailyGames.length){schedule.append(node("h3","","Basketball games"));for(const g of dailyGames)schedule.append(gameRow(g))}
 renderMyBookings();
 el("whoami").textContent=session?.email||"";
 el("login-button").hidden=!!session;
 el("login-button").disabled=!connected;
 el("coach-welcome").hidden=!!session;
 el("coach-signin").disabled=!connected;el("coach-register").disabled=!connected;
 el("booking-area").hidden=!session||!isCoach()||!roleReady.coach||!roleReady.admin;
 el("logout-button").hidden=!session;
 const pendingChecks=Object.keys(live).filter(name=>!live[name]).map(name=>checkNames[name]+(dataErrors[name]?" ("+dataErrors[name]+")":""));
 const message=!ready?"Booking service is not configured.":!connected?(serviceError||"Connecting to the booking service…"):!authKnown?"Checking sign-in…":!session?"":!roleReady.coach||!roleReady.admin?(serviceError||"Checking coach permissions…"):!isCoach()?"":!navigator.onLine?"You are offline. Reconnect to check live availability.":!liveReady()?"Booking is temporarily unavailable. Please try again.":"";
 el("setup-notice").hidden=!message;el("setup-notice").textContent=message;
 if(message&&isCoach()&&roleReady.coach&&roleReady.admin){const retry=document.createElement("button");retry.type="button";retry.className="btn secondary";retry.style.cssText="display:block;margin-top:12px";retry.textContent="Try again";retry.onclick=()=>{resetData();syncData();render()};el("setup-notice").append(retry);if(isAdmin()&&pendingChecks.length){const details=document.createElement("details"),summary=document.createElement("summary"),body=document.createElement("p");details.className="simple-details";summary.textContent="Connection details";body.textContent=pendingChecks.join(", ");details.append(summary,body);el("setup-notice").append(details)}}
 setStatus(liveReady()?"Booking ready":session?(message?"Booking unavailable":"Coach access"):"");
 renderAccount();renderAdmin();
}
el("previous-week").onclick=()=>selectDate(dateAdd(selected,-7)<parseKey(BOOKING_START)?parseKey(BOOKING_START):dateAdd(selected,-7));
el("next-week").onclick=()=>selectDate(dateAdd(selected,7)>parseKey(SEASON_END)?parseKey(SEASON_END):dateAdd(selected,7));
el("date-picker").onchange=()=>{if(el("date-picker").value)selectDate(parseKey(el("date-picker").value))};
el("today-button").onclick=()=>selectDate(easternToday()<parseKey(BOOKING_START)?parseKey(BOOKING_START):easternToday()>parseKey(SEASON_END)?parseKey(SEASON_END):easternToday());
el("makeup-button").onclick=()=>selectDate(parseKey(MAKEUP_SUNDAY));
el("saturday-button").onclick=()=>{const now=easternToday();const next=dateAdd(now,(6-now.getDay()+7)%7);selectDate(next<parseKey(BOOKING_START)?parseKey(BOOKING_START):next)};
document.querySelectorAll("[data-slot-filter]").forEach(b=>b.onclick=()=>{slotFilter=b.dataset.slotFilter;document.querySelectorAll("[data-slot-filter]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));render()});
el("next-open").onclick=()=>{if(!liveReady())return;let d=selected<easternToday()?easternToday():selected;for(;dateKey(d)<=SEASON_END;d=dateAdd(d,1)){if(daySlots(d).some(x=>x.slot.type==="open")){slotFilter="open";document.querySelectorAll("[data-slot-filter]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.slotFilter==="open")));selectDate(d);return}}bookingNotice="No remaining verified open times in the season.";render()};
el("login-button").onclick=()=>{if(!connected)return;el("auth-error").textContent="";el("auth-dialog").showModal()};
el("coach-signin").onclick=()=>el("login-button").click();
el("coach-register").onclick=()=>openRegistration();
el("my-bookings-jump").onclick=()=>{el("my-bookings").scrollIntoView({behavior:"smooth",block:"start"});el("my-bookings").focus({preventScroll:true})};
el("logout-button").onclick=async()=>{if(auth)await api.signOut(auth)};
el("auth-form").addEventListener("submit",async e=>{
 e.preventDefault();
 if(e.submitter?.value==="cancel"){el("auth-dialog").close();return}
 if(!connected)return;
 el("auth-error").textContent="";
 try{await api.signInWithEmailAndPassword(auth,e.target.elements.email.value,e.target.elements.password.value);el("auth-dialog").close();e.target.reset();setView("coach")}
 catch(err){el("auth-error").textContent="Unable to sign in. Check your login details."}
});
function showReservation(d,h){
 if(!canWrite()||slotInfo(d,h).type!=="open")return;
 activeSlot={d,h};el("reserve-title").textContent="Reserve practice";el("reserve-details").textContent=format(d,{weekday:"long",month:"long",day:"numeric"})+" · "+timeLabel(h);
 el("reserve-error").textContent="";el("reserve-form").reset();const profile=coaches.get(session.uid);el("team-input").value=(profile?.team||"").slice(0,70);el("coach-input").value=(profile?.name||"").slice(0,70);el("reserve-dialog").showModal();
}
el("reserve-form").addEventListener("submit",async e=>{
 e.preventDefault();
 if(e.submitter?.value==="cancel"){el("reserve-dialog").close();return}
 if(!activeSlot||!canWrite()){el("reserve-error").textContent="Live booking is unavailable. Reconnect and try again.";return;}
 const {d,h}=activeSlot,id=keySlot(activeSlot.d,activeSlot.h);
 if(slotInfo(d,h).type!=="open"){el("reserve-error").textContent="This slot is no longer open.";return}
 const team=inputValue("team-input"),coach=inputValue("coach-input"),uid=session.uid;
 if(!team||!coach){el("reserve-error").textContent="Enter a team and coach name.";return;}
 busy=true;const submit=e.target.querySelector('button[value="reserve"]');submit.disabled=true;render();
 try{
  await api.runTransaction(db,async transaction=>{
   const ref=api.doc(db,"slots",id),snapshot=await transaction.get(ref);
   const hold=await transaction.get(api.doc(db,"holds",d.getDay()+"_"+pad(h)));
   if(snapshot.exists()||hold.data()?.active===true)throw new Error("This hour is no longer available.");
   if(session?.uid!==uid||!liveReady()||isPast(d,h))throw new Error("Booking is no longer available.");
   transaction.set(ref,{date:dateKey(d),hour:h,kind:"reservation",team,coach,uid,createdAt:api.serverTimestamp()});
  });
  el("reserve-dialog").close();bookingNotice="Reservation confirmed: "+format(d,{weekday:"short",month:"short",day:"numeric"})+" · "+timeLabel(h)+". See My reservations below.";
 }catch(err){el("reserve-error").textContent=err.code==="permission-denied"?"Booking was not authorized. Ask the coordinator to publish the latest rules.":err.message||"Reservation could not be saved."}
 finally{busy=false;submit.disabled=false;render()}
});
function renderMyBookings(){
 const list=el("my-booking-list");list.replaceChildren();el("my-bookings").hidden=!session||!isCoach();el("my-bookings-count").textContent="";
 el("next-open").disabled=!liveReady();
 if(!session||!isCoach())return;
 if(!liveReady()){list.append(node("p","muted","Your reservations will appear when live data is verified."));return}
 const entries=[...bookings.values()].filter(r=>r.kind==="reservation"&&r.uid===session.uid&&!isPast(parseKey(r.date),r.hour)).sort((a,b)=>a.date.localeCompare(b.date)||a.hour-b.hour);
 el("my-bookings-count").textContent="("+entries.length+")";
 if(!entries.length){list.append(node("p","muted","No upcoming reservations."));return}
 for(const r of entries){const row=node("div","my-booking-row"),info=node("div","coach-info"),actions=node("div","account-actions"),view=node("button","btn secondary","View"),cancel=node("button","btn secondary","Cancel");info.append(node("strong","",r.team),node("small","",format(parseKey(r.date),{weekday:"short",month:"short",day:"numeric"})+" · "+timeLabel(r.hour)));if(WEDDING_DATES.has(r.date))info.append(node("small","closure-label","Wedding closure — cancel and rebook"));view.type=cancel.type="button";view.onclick=()=>selectDate(parseKey(r.date));cancel.disabled=!canWrite();cancel.onclick=()=>cancelBooking(parseKey(r.date),r.hour,r);actions.append(view,cancel);row.append(info,actions);list.append(row)}
}
const sameRecord=(a,b)=>a&&b&&a.uid===b.uid&&a.kind===b.kind&&a.createdAt?.isEqual?.(b.createdAt)===true;
async function removeSlot(d,h,record){
 const uid=session.uid;busy=true;render();
 try{
   await api.runTransaction(db,async tx=>{const ref=api.doc(db,"slots",keySlot(d,h)),snap=await tx.get(ref);if(!sameRecord(snap.data(),record)||session?.uid!==uid)throw Error("Reservation changed. Refresh and try again.");tx.delete(ref)});
   bookingNotice="Reservation or block removed.";
 }catch(err){bookingNotice="Could not remove this entry. Refresh and try again."}
 finally{busy=false;render()}
}
async function cancelBooking(d,h,record){
 if(!canWrite()||(!isAdmin()&&record.uid!==session.uid))return;
 if(!confirm("Cancel "+record.team+" on "+format(d,{month:"short",day:"numeric"})+" at "+timeLabel(h)+"?"))return;
 await removeSlot(d,h,record);
}
function adminAction(d,h,slot){
 if(!canWrite()||!isAdmin()||slot.fixed)return;
 if(slot.weekly){
   const id=d.getDay()+"_"+pad(h);
   if(!confirm("Remove this recurring hold?"))return;
   busy=true;render();api.deleteDoc(api.doc(db,"holds",id)).then(()=>{bookingNotice="Recurring hold removed."}).catch(()=>{bookingNotice="Could not remove recurring hold."}).finally(()=>{busy=false;render()});return;
 }
 if(slot.record){if(confirm("Remove this reservation or blocked hour?"))removeSlot(d,h,slot.record);return}
 if(slot.type!=="open")return;
 adminSlot={d,h};el("block-form").reset();el("block-repeat").querySelector('option[value="weekly"]').disabled=dateKey(d)===MAKEUP_SUNDAY;el("block-error").textContent="";el("block-details").textContent=format(d,{weekday:"long",month:"long",day:"numeric"})+" · "+timeLabel(h);el("block-dialog").showModal();
}
el("block-form").addEventListener("submit",async e=>{
 e.preventDefault();if(e.submitter?.value==="cancel"){el("block-dialog").close();return}
 if(!adminSlot||!canWrite()||!isAdmin())return;
 const {d,h}=adminSlot,uid=session.uid,reason=el("block-reason").value.trim(),weekly=el("block-repeat").value==="weekly"&&dateKey(d)!==MAKEUP_SUNDAY;
 if(!reason||slotInfo(d,h).type!=="open"){el("block-error").textContent="Choose a reason and an available time.";return}
 busy=true;el("block-submit").disabled=true;render();
 try{
  await api.runTransaction(db,async tx=>{
   const holdRef=api.doc(db,"holds",d.getDay()+"_"+pad(h));
   const hold=await tx.get(holdRef);if(hold.data()?.active===true)throw Error("A weekly hold already exists.");
   if(weekly){
     const dates=[];for(let x=parseKey(BOOKING_START);dateKey(x)<=SEASON_END;x=dateAdd(x,1))if(x.getDay()===d.getDay()&&daySlots(x).some(y=>y.h===h&&["open","reserved","blocked"].includes(y.slot.type)&&!y.slot.fixed)&&!isPast(x,h))dates.push(x);
     for(const x of dates){const snap=await tx.get(api.doc(db,"slots",keySlot(x,h)));if(snap.exists())throw Error("A reservation or block already exists on "+dateKey(x)+". Remove it first or block a single date.")}
     if(session?.uid!==uid||!isAdmin())throw Error("Administrator access changed.");
     tx.set(holdRef,{active:true,team:reason.slice(0,70),coach:"Assigned weekly practice"});
   }else{
     const ref=api.doc(db,"slots",keySlot(d,h)),snap=await tx.get(ref);if(snap.exists())throw Error("Already reserved.");
     if(session?.uid!==uid||!isAdmin())throw Error("Administrator access changed.");
     tx.set(ref,{date:dateKey(d),hour:h,kind:"block",reason,uid,createdAt:api.serverTimestamp()});
   }
  });
  el("block-dialog").close();bookingNotice=weekly?"Recurring hold saved.":"Time blocked successfully.";
 }catch(err){el("block-error").textContent=err.message||"Unable to save block."}
 finally{busy=false;el("block-submit").disabled=false;render()}
});
function stopAdminList(){if(adminUnsub)adminUnsub();adminUnsub=null;adminList=new Map();adminListFresh=false;adminError="";adminNotice="";adminBusy.clear()}
function syncAdminList(){
 if(!adminVerified()){stopAdminList();return}
 if(adminUnsub)return;
 const uid=session.uid;
 adminUnsub=api.onSnapshot(api.collection(db,"coaches"),{includeMetadataChanges:true},snap=>{
   if(session?.uid!==uid||!isAdmin())return;
   adminList=new Map(snap.docs.map(doc=>[doc.id,doc.data()]));
   adminListFresh=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;
   if(adminListFresh)adminError="";
   renderAdmin();
 },()=>{if(session?.uid!==uid)return;adminListFresh=false;adminError="Coach list could not be loaded. Check the published Firebase rules and refresh.";renderAdmin()});
}
function resetData(){dataGeneration++;dataListeners.forEach(fn=>fn());dataListeners=[];bookings=new Map();holds=new Map();live={slots:false,holds:false,rules:false};dataErrors={}}
function syncData(){
 if(!isCoach()||!roleReady.coach||!roleReady.admin){resetData();return}
 if(dataListeners.length)return;
 const uid=session.uid,generation=dataGeneration;
 for(const name of ["slots","holds","rules"]){
  const ref=name==="rules"?api.doc(db,"schedulerStatus","launch-v4"):api.collection(db,name);
  dataListeners.push(api.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
    if(session?.uid!==uid||generation!==dataGeneration)return;
    live[name]=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;
    if(live[name])delete dataErrors[name];
    if(name!=="rules"){const map=new Map();snap.forEach(doc=>map.set(doc.id,doc.data()));if(name==="slots")bookings=map;else holds=map}
    if(liveReady())serviceError="";
    render();
  },err=>{if(session?.uid!==uid||generation!==dataGeneration)return;live[name]=false;dataErrors[name]=err.code==="permission-denied"?"permission denied — check Firebase rules":err.code||"connection error";render()}));
 }
}
async function boot(){
 if(!ready){render();return}
 try{
 const firebaseApp=await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js");
 const firebaseAuth=await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js");
 const firestore=await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js");
 api={...firebaseAuth,...firestore};
 const app=firebaseApp.initializeApp(firebaseConfig);auth=api.getAuth(app);db=api.getFirestore(app);connected=true;render();
 api.onAuthStateChanged(auth,user=>{
  if(unsubscribe)unsubscribe.forEach(fn=>fn());
  resetData();stopAdminList();session=user;authKnown=true;bookingNotice="";el("coach-account-message").textContent="";el("coach-request-form").reset();unsubscribe=[];coaches=new Map();admins=new Map();roleReady={coach:false,admin:false};serviceError="";
  if(user){
   for(const [collection,role] of [["coaches","coach"],["admins","admin"]]){
    unsubscribe.push(api.onSnapshot(api.doc(db,collection,user.uid),{includeMetadataChanges:true},snap=>{
      if(session?.uid!==user.uid)return;
      const map=new Map(snap.exists()?[[user.uid,snap.data()]]:[]);
      if(role==="coach")coaches=map;else admins=map;
      roleReady[role]=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;syncData();syncAdminList();render();
    },err=>{if(session?.uid!==user.uid)return;roleReady[role]=false;serviceError="Unable to verify coach permissions. Refresh or contact the coordinator.";syncData();syncAdminList();render()}));
   }
  }
  render();
 },()=>{serviceError="Could not verify sign-in. Refresh to retry.";connected=false;resetData();stopAdminList();render()});
 }catch(err){connected=false;serviceError="Could not connect to the reservation service. Bookings are unavailable.";render();console.error(err)}
}
window.addEventListener("offline",()=>{stopAdminList();render()});window.addEventListener("online",()=>{resetData();syncData();syncAdminList();render()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){today=easternToday();render();renderFamily();if(chosenTeam&&currentView==="parent")openTeam(chosenTeam)}});

/* Parent directory: published practices are independent of Firebase. */
let parentSport="All", chosenTeam=null;
const teamSport=p=>p[2].startsWith("Gym")?"Basketball":"Cheerleading";
const teams=[...practiceRows].sort((a,b)=>a[4].localeCompare(b[4]));
const parentDate=d=>new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric"}).format(d);
const teamDates=p=>Array.from({length:12},(_,i)=>dateAdd(parseKey("2026-12-13"),p[0]+7*i));
const timeRange=p=>exactTime(p[1])+" – "+exactTime(p[1]+1);
const node=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
function setView(view){
 if(view==="admin"&&!adminVerified())view="coach";
 currentView=view;
 for(const v of ["home","schedule","parent","more","coach","admin"])el(v+"-view").hidden=v!==view;
 el("system-status").hidden=view!=="coach"&&view!=="admin";
 const navView=["coach","admin"].includes(view)?"more":view;
 for(const v of ["home","schedule","parent","more"]){const button=el(v+"-tab");if(v===navView)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current")}
 for(const v of ["coach","admin"])el(v+"-tab").setAttribute("aria-pressed",String(v===view));
 if(view!=="parent"&&new URL(location.href).searchParams.has("team"))updateParentURL(null);
 if(view==="home"||view==="schedule")renderFamily();
 if(view==="coach")render();else if(view==="admin")renderAdmin();
 window.scrollTo({top:0,behavior:"instant"});
}
function updateParentURL(team){
 const url=new URL(location.href);if(team)url.searchParams.set("team",team[4]);else url.searchParams.delete("team");
 history.replaceState(null,"",url);
}
function renderDirectory(){
 const normalize=v=>v.toLowerCase().replace(/[–—]/g,"-").trim();
 const q=normalize(el("team-search").value),grade=el("team-grade").value;
 const matches=teams.filter(p=>(parentSport==="All"||teamSport(p)===parentSport)&&(!grade||p[3]===grade)&&(!q||q.split(/\s+/).every(word=>normalize([p[4],p[3],teamSport(p),p[2],names[p[0]]].join(" ")).includes(word))));
 el("team-count").textContent=matches.length+" "+(matches.length===1?"team":"teams");
 const list=el("team-results");list.replaceChildren();
 if(!matches.length){list.append(node("p","parent-empty","No teams match. Try another name or grade."));return}
 for(const p of matches){
  const btn=node("button","team-card");btn.type="button";
  const initials=p[4].split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase();
  const mark=node("span","team-mark "+(teamSport(p)==="Cheerleading"?"cheer-mark":""),initials);mark.setAttribute("aria-hidden","true");
  const body=node("span","team-card-body");body.append(node("strong","",p[4]),node("small","",teamSport(p)+" · "+p[3]),node("small","team-card-time",names[p[0]]+" · "+timeRange(p)+" · "+p[2]));
  if(followed.has(p[4]))body.append(node("small","following-label","Following ✓"));
  const arrow=node("span","team-chevron","›");arrow.setAttribute("aria-hidden","true");btn.append(mark,body,arrow);btn.onclick=()=>{openTeam(p);el("team-detail").scrollIntoView({block:"start",behavior:"smooth"})};list.append(btn);
 }
}
function closeTeam(){
 chosenTeam=null;el("parent-search-area").hidden=false;el("parent-footer").hidden=false;el("team-detail").hidden=true;el("team-directory").hidden=false;updateParentURL(null);renderDirectory();
}
function openTeam(p){
 if(currentView!=="parent")setView("parent");
 chosenTeam=p;updateParentURL(p);el("team-directory").hidden=true;el("parent-search-area").hidden=true;el("parent-footer").hidden=true;
 const section=el("team-detail");section.hidden=false;section.replaceChildren();
 const back=node("button","back-teams","‹ Find another team");back.type="button";back.onclick=()=>{closeTeam();el("team-search").focus()};section.append(back);
 const top=node("div","team-detail-top");const type=node("span","kicker",teamSport(p)+" · "+p[3]);const title=node("h2","",p[4]);title.id="team-title";top.append(type,title,node("p","",names[p[0]]+"s · "+timeRange(p)+" · The Foundery – "+p[2]+" · Eastern time"));section.append(top);
 const dates=teamDates(p),affected=dates.some(d=>WEDDING_DATES.has(dateKey(d))),next=dates.find(d=>!WEDDING_DATES.has(dateKey(d))&&(dateKey(d)>dateKey(easternToday())||(dateKey(d)===dateKey(easternToday())&&p[1]+1>easternHour())));
 if(affected){const alert=node("aside","schedule-alert");alert.append(node("strong","","Practice change: "+(p[0]===3?"December 30":"December 31")),node("p","","The original practice must be rescheduled due to a wedding. Makeup dates are January 2 and 3. Your coach will confirm the replacement time."));section.append(alert)}
 const nextCard=node("div","next-practice");nextCard.append(node("span","kicker",next?"NEXT SCHEDULED PRACTICE":"SEASON COMPLETE"),node("strong","",next?parentDate(next):"All 12 published practice dates have passed."));if(next)nextCard.append(node("span","",timeRange(p)+" · "+p[2]));section.append(nextCard);
 const actions=node("div","team-actions");const copy=node("button","btn secondary","Share team schedule");copy.type="button";copy.onclick=async()=>{try{if(navigator.share){await navigator.share({title:p[4]+" | Upward schedule",url:location.href})}else if(navigator.clipboard){await navigator.clipboard.writeText(location.href);copy.textContent="Link copied"}else{window.prompt("Copy this team schedule link:",location.href)}}catch(e){if(e.name!=="AbortError")window.prompt("Copy this team schedule link:",location.href)}};const follow=makeButton(followed.has(p[4])?"Following ✓":"Follow team","btn primary",()=>{toggleFollow(p[4]);follow.textContent=followed.has(p[4])?"Following ✓":"Follow team";follow.setAttribute("aria-pressed",String(followed.has(p[4])))});follow.setAttribute("aria-pressed",String(followed.has(p[4])));actions.append(follow,copy);section.append(actions);
 section.append(node("h3","season-list-heading","All practice dates"));
 const list=node("div","practice-date-list");
 dates.forEach((d,i)=>{const item=node("div","practice-date-row"+(WEDDING_DATES.has(dateKey(d))?" reschedule-date":next&&dateKey(d)===dateKey(next)?" next-date":""));const date=node("div","date-tile");date.append(node("span","",d.toLocaleDateString("en-US",{month:"short"})),node("b","",String(d.getDate())));const info=node("div","practice-date-info");info.append(node("strong","",parentDate(d)),node("small","",WEDDING_DATES.has(dateKey(d))?"Wedding closure · makeup time pending":timeRange(p)+" · "+p[2]));const week=node("span","practice-week",WEDDING_DATES.has(dateKey(d))?"Reschedule":["2026-12-24","2026-12-25","2026-12-31","2027-01-01"].includes(dateKey(d))?"Confirm holiday":"Week "+(i+1));item.append(date,info,week);list.append(item)});section.append(list);
 const teamGames=gamesForTeam(p[4]);section.append(node("h3","season-list-heading",teamSport(p)==="Basketball"?"Game schedule · "+teamGames.length+" games":"Cheer game assignments"));
 if(teamGames.length){const list=node("div","team-game-list");for(const g of teamGames)list.append(gameRow(g,p[4],true));section.append(list)}
 else section.append(node("p","muted","Cheer game assignments have not been published."));
}


/* Public family home: only team names are stored on this device. */
const FOLLOW_KEY="upward-central:2026-27:teams";
const teamNames=new Set(teams.map(p=>p[4]));
let followed=new Set(),draftFollow=new Set(), storageIssue=false;
try{const stored=JSON.parse(localStorage.getItem(FOLLOW_KEY)||"[]");if(Array.isArray(stored))followed=new Set(stored.filter(x=>teamNames.has(x)))}catch(err){storageIssue=true}
function makeButton(label,cls,action){const b=node("button",cls,label);b.type="button";b.onclick=action;return b}
function saveFollow(){
 try{localStorage.setItem(FOLLOW_KEY,JSON.stringify([...followed]));storageIssue=false}catch(err){storageIssue=true}
 renderFamily();renderDirectory();
}
function toggleFollow(name){if(!teamNames.has(name))return;if(followed.has(name))followed.delete(name);else followed.add(name);saveFollow()}
function openFollow(){
 draftFollow=new Set(followed);el("follow-search").value="";renderFollowOptions();el("follow-dialog").showModal();
}
function renderFollowOptions(){
 const q=el("follow-search").value.trim().toLowerCase(),list=el("follow-options");list.replaceChildren();
 for(const p of teams.filter(p=>[p[4],p[3],teamSport(p)].join(" ").toLowerCase().includes(q))){
   const label=node("label","follow-option"),check=node("input"),info=node("span","follow-info");check.type="checkbox";check.checked=draftFollow.has(p[4]);check.onchange=()=>{if(check.checked)draftFollow.add(p[4]);else draftFollow.delete(p[4]);updateFollowCount()};
   info.append(node("strong","",p[4]),node("small","",teamSport(p)+" · "+p[3]));label.append(info,check);list.append(label);
 }
 if(!list.children.length)list.append(node("p","muted","No matching teams."));
 updateFollowCount();
}
function updateFollowCount(){el("follow-count").textContent=draftFollow.size+" "+(draftFollow.size===1?"team":"teams")+" selected"}
el("follow-search").addEventListener("input",renderFollowOptions);
el("follow-form").addEventListener("submit",e=>{
 e.preventDefault();if(e.submitter?.value==="save"){followed=new Set(draftFollow);saveFollow();if(chosenTeam&&currentView==="parent")openTeam(chosenTeam)}el("follow-dialog").close();
});
const gamesForTeam=name=>gameSchedule.filter(g=>g.home===name||g.away===name);
const upcomingGame=g=>g.date>=dateKey(easternToday());
function familyEvents(includeClosures=true){
 const now=easternToday(),hour=easternHour(),events=[];
 for(const p of teams.filter(p=>followed.has(p[4])))for(const d of teamDates(p)){
   const closed=WEDDING_DATES.has(dateKey(d));
   if((closed&&!includeClosures)||dateKey(d)<dateKey(now)||(dateKey(d)===dateKey(now)&&p[1]+1<=hour))continue;
   events.push({p,d,closed});
 }
 for(const g of gameSchedule){if(!upcomingGame(g)||(!followed.has(g.home)&&!followed.has(g.away)))continue;const name=followed.has(g.home)?g.home:g.away;const p=teams.find(p=>p[4]===name);events.push({p,d:parseKey(g.date),closed:false,game:g})}
 return events.sort((a,b)=>dateKey(a.d).localeCompare(dateKey(b.d))||(a.game?.hour??a.p[1])-(b.game?.hour??b.p[1])||a.p[4].localeCompare(b.p[4]));
}
function relativeDay(d){
 const now=easternToday(),days=Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000);
 return days===0?"Today":days===1?"Tomorrow":days>1?"In "+days+" days":"";
}
function eventRow(event,featured=false){
 if(event.game)return gameRow(event.game,event.p[4],true);
 const {p,d,closed}=event,card=node("article",featured?"central-event featured-event":"central-event"),tile=node("div","event-date-tile"),meta=node("div","event-info");
 tile.append(node("span","",format(d,{month:"short"})),node("b","",String(d.getDate())));
 meta.append(node("span","event-type",closed?"Reschedule required":featured?"Next practice · "+relativeDay(d):relativeDay(d)||"Practice"),node("strong","event-team",p[4]),node("span","event-date",format(d,{weekday:"long"})+" · "+(closed?"New time pending":timeRange(p))),node("span","event-time",closed?"Wedding closure":p[2]+" · "+teamSport(p)));
 if(!closed&&["2026-12-24","2026-12-25","2027-01-01"].includes(dateKey(d)))meta.append(node("small","event-note","Confirm holiday practice with your coach."));
 const details=makeButton("›","event-link",()=>openTeam(p));details.setAttribute("aria-label","View "+p[4]+" schedule");card.append(tile,meta,details);if(closed)card.classList.add("event-closed");return card;
}
function renderFamily(){
 const home=el("home-upcoming"),chips=el("home-teams"),schedule=el("family-schedule-list"),updates=el("home-updates"),game=el("game-day-card");
 home.replaceChildren();chips.replaceChildren();schedule.replaceChildren();updates.replaceChildren();game.replaceChildren();
 const picks=teams.filter(p=>followed.has(p[4])),events=familyEvents(),active=events.filter(e=>!e.closed);
 el("home-today").textContent=format(easternToday(),{weekday:"long",month:"long",day:"numeric"});
 el("home-heading").textContent=picks.length?"Upcoming":"Your season";
 el("home-intro").hidden=true;
 el("edit-teams").hidden=!picks.length;
 el("edit-teams").textContent="Edit teams";
 el("home-schedule").hidden=!picks.length;
 el("calendar-export").hidden=scheduleMode!=="mine"||!active.length;el("calendar-note").hidden=el("calendar-export").hidden;
 for(const p of picks)chips.append(makeButton(p[4],"team-pill",()=>openTeam(p)));
 if(!picks.length){
   const welcome=node("div","central-empty team-setup"),title=node("h3","","Follow your teams"),desc=node("p","","Keep practices, games and updates for your family in one place.");
   welcome.append(title,desc,makeButton("Select teams","btn primary wide-action",openFollow));home.append(welcome);
   schedule.append(node("p","muted","Select teams to see your schedule."),makeButton("Select teams","btn primary wide-action",openFollow));
 }else{
   const first=active[0];
   if(first)home.append(eventRow(first,true));else home.append(node("p","central-empty","No upcoming scheduled events."));
   const nextByTeam=new Set(first?[first.p[4]+":"+(first.game?"game":"practice")]:[]);for(const event of active){const key=event.p[4]+":"+(event.game?"game":"practice");if(nextByTeam.has(key))continue;home.append(eventRow(event));nextByTeam.add(key)}
   if(!events.length)schedule.append(node("p","central-empty","No remaining published events for your teams."));
   let last="";for(const event of events){const date=dateKey(event.d);if(date!==last){schedule.append(node("h3","schedule-date-heading",parentDate(event.d)));last=date}schedule.append(eventRow(event))}
 }
 if(storageIssue)home.append(node("p","muted","Your browser may not save team selections between visits."));
 const now=dateKey(easternToday());
 if(now<="2027-01-03"){
   const affected=picks.filter(p=>p[0]===3||p[0]===4);
   const alert=node("article","news-row"),icon=node("span","news-mark","!"),info=node("div","news-info");
   info.append(node("span","news-label","Schedule change"),node("strong","",affected.length?"Dec 30–31 · "+affected.map(p=>p[4]).join(", "):"Dec 30–31 practices"),node("p","","Gym closed for a wedding. Makeup dates Jan 2–3; confirm times with your coach."));alert.append(icon,info);updates.append(alert);
 }else updates.append(node("p","muted","No additional updates posted."));
 const nextGame=gameSchedule.find(upcomingGame),gameDay=nextGame?.date===now;
 const icon=node("span","news-mark game-mark",nextGame?String(parseKey(nextGame.date).getDate()).padStart(2,"0"):"✓"),info=node("div","news-info");
 info.append(node("span","news-label","Basketball"),node("strong","",gameDay?"It's game day":nextGame?"Game day · "+format(parseKey(nextGame.date),{month:"long",day:"numeric"}):"Published game season complete"),node("p","",nextGame?"9 games · The Foundery Gym":"View the complete season schedule."),makeButton("View all games →","text-action",openLeague));game.append(icon,info);
 renderLeague();
}
let scheduleMode="mine";
function gameRow(g,team=null,showDate=false){
 const card=node("article","game-row"),time=node("div","game-time"),info=node("div","game-info");
 time.append(node("strong","",exactTime(g.hour)),node("small","","Week "+g.week));
 if(showDate)info.append(node("small","game-date",parentDate(parseKey(g.date))));
 if(team){const opponent=g.home===team?g.away:g.home;info.append(node("strong","","vs "+opponent),node("small","",team+" · "+(g.home===team?"Home":"Away")+" · "+g.division))}
 else{const home=node("div","game-match"),away=node("div","game-match");home.append(node("strong","",g.home),node("small","","Home"));away.append(node("strong","",g.away),node("small","","Away"));info.append(home,away,node("small","",g.division))}
 info.append(node("small","",g.location));card.append(time,info);return card;
}
function setScheduleMode(mode){
 scheduleMode=mode;const mine=mode==="mine";el("my-schedule-mode").setAttribute("aria-pressed",String(mine));el("league-schedule-mode").setAttribute("aria-pressed",String(!mine));el("family-schedule-list").hidden=!mine;el("league-games").hidden=mine;
 el("calendar-export").hidden=!mine||!familyEvents(false).length;el("calendar-note").hidden=el("calendar-export").hidden;
 el("schedule-edit").hidden=!mine;
 if(!mine)renderLeague();
}
function openLeague(){setView("schedule");setScheduleMode("league")}
function renderLeague(){
 const select=el("game-week");
 if(!select.options.length){for(const date of [...new Set(gameSchedule.map(g=>g.date))]){const o=node("option","",format(parseKey(date),{month:"long",day:"numeric",weekday:"short"}));o.value=date;select.append(o)}select.value=gameSchedule.find(upcomingGame)?.date||gameSchedule[0].date}
 const division=el("game-division").value,day=select.value,list=el("league-game-list");list.replaceChildren();
 const matches=gameSchedule.filter(g=>g.date===day&&(!division||g.division===division));el("game-week-summary").textContent=matches.length+" games · Eastern time · The Foundery Gym";
 for(const g of matches)list.append(gameRow(g));
}
el("my-schedule-mode").onclick=()=>setScheduleMode("mine");
el("league-schedule-mode").onclick=()=>setScheduleMode("league");
el("game-week").onchange=renderLeague;el("game-division").onchange=renderLeague;el("directory-games").onclick=openLeague;

function calendarEscape(s){return String(s).replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;")}
function utcCalendarTime(d,h){
 const hours=Math.floor(h),mins=Math.round((h-hours)*60);
 // All published practices occur before Eastern daylight saving starts March 14, 2027.
 return new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),hours+5,mins)).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
}
function buildCalendar(events){
 const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//The Foundery//Upward Central//EN","CALSCALE:GREGORIAN","X-WR-CALNAME:Upward Schedule"];
 for(const {p,d,closed,game} of events){if(closed)continue;if(game){lines.push("BEGIN:VEVENT","UID:game-"+game.date+"-"+game.hour+"@upward.thefoundery.church","DTSTAMP:"+stamp,"DTSTART:"+utcCalendarTime(d,game.hour),"SUMMARY:"+calendarEscape(game.home+" vs "+game.away),"LOCATION:"+calendarEscape(game.location),"DESCRIPTION:"+calendarEscape("Week "+game.week+" · "+game.division+" · Home: "+game.home+" · Away: "+game.away+" · Start time only; end time not provided."),"END:VEVENT");continue}lines.push("BEGIN:VEVENT","UID:"+dateKey(d)+"-"+p[4].toLowerCase().replace(/[^a-z0-9]+/g,"-")+"@upward.thefoundery.church","DTSTAMP:"+stamp,"DTSTART:"+utcCalendarTime(d,p[1]),"DTEND:"+utcCalendarTime(d,p[1]+1),"SUMMARY:"+calendarEscape(p[4]+" practice"),"LOCATION:"+calendarEscape("The Foundery - "+p[2]),"DESCRIPTION:"+calendarEscape("Published Upward practice. Confirm holiday changes with your coach."),"END:VEVENT")}
 return lines.concat("END:VCALENDAR","").join("\r\n");
}
function downloadCalendar(){
 const events=familyEvents(false);if(!events.length)return;
 const url=URL.createObjectURL(new Blob([buildCalendar(events)],{type:"text/calendar;charset=utf-8"})),a=node("a");a.href=url;a.download="upward-schedule.ics";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
el("calendar-export").onclick=downloadCalendar;
for(const id of ["edit-teams","schedule-edit","more-teams"])el(id).onclick=openFollow;
el("home-schedule").onclick=()=>{setView("schedule");setScheduleMode("mine")};
el("home-tab").onclick=()=>setView("home");
el("schedule-tab").onclick=()=>setView("schedule");
el("more-tab").onclick=()=>setView("more");
document.querySelectorAll("[data-central-back]").forEach(b=>b.onclick=()=>setView("more"));

/* Self-service accounts; Firebase rules are the authoritative access control. */
function renderAccount(){
 const visible=!!session&&!isCoach()&&roleReady.coach&&roleReady.admin;
 el("coach-account-panel").hidden=!visible;
 el("verification-actions").hidden=true;el("coach-request-form").hidden=true;
 if(!visible)return;
 const record=coaches.get(session.uid);
 let title,desc;
 if(record){
   const pending=coachStatus(record)==="pending";
   title=pending?"Approval pending":"Coach access disabled";
   desc=pending?"Your request has been submitted. The coordinator will review it before you can reserve gym time.":"Your booking access is disabled. Contact the Upward coordinator to request reinstatement.";
 }else if(!session.emailVerified){
   title="Verify your email";desc="Open the verification link in your email, then return here and select I verified my email.";
   el("verification-actions").hidden=false;
 }else{
   title="Request coach access";desc="Tell the coordinator your name and team. Your access stays disabled until approved.";
   el("coach-request-form").hidden=false;
 }
 el("coach-account-title").textContent=title;el("coach-account-description").textContent=desc;
 for(const id of ["verify-refresh","verify-resend","request-submit"])el(id).disabled=accountBusy||!navigator.onLine;
}
function accountMessage(msg){el("coach-account-message").textContent=msg}
function openRegistration(){if(!connected||session)return;el("auth-dialog").close();el("register-message").textContent="";el("register-dialog").showModal()}
el("open-register").onclick=openRegistration;
el("forgot-password").onclick=async()=>{
 const email=el("auth-form").elements.email.value.trim();
 if(!email||!el("auth-form").elements.email.checkValidity()){el("auth-error").textContent="Enter your email first.";return}
 const button=el("forgot-password");button.disabled=true;
 try{await api.sendPasswordResetEmail(auth,email);el("auth-error").textContent="If an account exists, a password reset email will be sent."}
 catch(err){el("auth-error").textContent=err.code==="auth/user-not-found"?"If an account exists, a password reset email will be sent.":"Unable to send a reset email right now. Try again later."}
 finally{button.disabled=false}
};
el("register-form").addEventListener("submit",async e=>{
 e.preventDefault();
 if(e.submitter?.value==="cancel"){el("register-dialog").close();return}
 if(!connected||session||accountBusy)return;
 accountBusy=true;el("register-submit").disabled=true;el("register-message").textContent="";
 try{
   const result=await api.createUserWithEmailAndPassword(auth,e.target.elements.email.value.trim(),e.target.elements.password.value);
   el("register-dialog").close();e.target.reset();setView("coach");
   try{await api.sendEmailVerification(result.user);accountMessage("Verification email sent. Check your inbox and spam folder.")}
   catch(err){accountMessage("Account created. Use Resend verification to send your verification email.")}
 }catch(err){el("register-message").textContent=err.code==="auth/weak-password"?"Choose a stronger password.":err.code==="auth/operation-not-allowed"?"Registration is not enabled. Contact the coordinator.":"Unable to create account. If you already have an account, sign in or reset your password."}
 finally{accountBusy=false;el("register-submit").disabled=false;render()}
});
async function verificationAction(resend){
 if(!session||accountBusy||!navigator.onLine)return;
 const user=session;accountBusy=true;renderAccount();accountMessage("");
 try{
   await user.reload();await user.getIdToken(true);
   if(session?.uid!==user.uid)return;
   if(user.emailVerified)accountMessage("Email verified. Complete your coach request below.");
   else if(resend){await api.sendEmailVerification(user);accountMessage("Verification email sent. Check your inbox and spam folder.")}
   else accountMessage("Your email is not verified yet. Open the link from your email and try again.");
 }catch(err){accountMessage("Unable to check or send verification right now. Try again shortly.")}
 finally{accountBusy=false;renderAccount()}
}
el("verify-refresh").onclick=()=>verificationAction(false);
el("verify-resend").onclick=()=>verificationAction(true);
el("coach-request-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!session||isCoach()||accountBusy||!roleReady.coach||!roleReady.admin||coaches.has(session.uid)||!navigator.onLine)return;
 const user=session,name=e.target.elements.name.value.trim(),team=e.target.elements.team.value.trim();
 if(!name||!team){accountMessage("Enter your name and team.");return}
 accountBusy=true;renderAccount();accountMessage("");
 try{
   await user.reload();await user.getIdToken(true);
   if(session?.uid!==user.uid||!user.emailVerified)throw Error("Verify your email first.");
   const ref=api.doc(db,"coaches",user.uid);
   await api.runTransaction(db,async tx=>{
     const snap=await tx.get(ref);
     if(snap.exists())throw Error("A coach record already exists.");
     tx.set(ref,{active:false,reviewed:false,name,email:user.email,team,requestedAt:api.serverTimestamp()});
   });
   if(session?.uid===user.uid){e.target.reset();accountMessage("Request submitted. Your coordinator can now review it.")}
 }catch(err){if(session?.uid===user.uid)accountMessage(err.code==="permission-denied"?"Request was not saved. Ask the coordinator to publish the updated Firebase rules.":"Could not submit the request. Refresh and try again.")}
 finally{accountBusy=false;renderAccount()}
});
function renderAdmin(){
 const authorized=!!adminVerified();
 el("admin-tab").hidden=!authorized;
 if(!authorized){
   el("coach-list").replaceChildren();
   for(const s of ["pending","approved","disabled"])el("count-"+s).textContent="—";
   el("admin-message").textContent="";
   if(currentView==="admin")setView("more");
   return;
 }
 const list=el("coach-list");list.replaceChildren();
 const entries=adminListFresh?[...adminList.entries()]:[];
 for(const s of ["pending","approved","disabled"])el("count-"+s).textContent=adminListFresh?String(entries.filter(([,r])=>coachStatus(r)===s).length):"—";
 el("admin-message").textContent=adminError||(!adminListFresh?"Verifying coach list…":adminNotice);
 if(!adminListFresh)return;
 const q=el("coach-search").value.trim().toLowerCase();
 const order={pending:0,approved:1,disabled:2};
 const filtered=entries.filter(([id,r])=>(adminFilter==="all"||coachStatus(r)===adminFilter)&&[r.name,r.email,r.team,id].some(x=>String(x||"").toLowerCase().includes(q))).sort((a,b)=>order[coachStatus(a[1])]-order[coachStatus(b[1])]||String(a[1].name||a[1].email||a[0]).localeCompare(String(b[1].name||b[1].email||b[0])));
 if(!filtered.length){list.append(node("p","muted",entries.length?"No coaches match this filter.":"No coach accounts have requested access yet. Share the registration link to get started."));return}
 for(const [id,r] of filtered){
   const status=coachStatus(r),item=node("article","coach-row"),info=node("div","coach-info"),actions=node("div","coach-row-actions");
   info.append(node("strong","",r.name||r.email||"Existing coach"),node("span","",r.email||"UID: "+id),node("small","",r.team||"Legacy record · no team information"));
   actions.append(node("span","coach-status "+status,status==="pending"?"Pending":status==="approved"?"Approved":"Disabled"));
   const action=(label,active,cls)=>{const b=node("button","btn "+cls,label);b.type="button";b.disabled=adminBusy.has(id)||id===session.uid;b.onclick=()=>reviewCoach(id,r,active);actions.append(b)};
   if(status==="pending"){action("Approve",true,"primary");action("Decline",false,"secondary")}
   else if(status==="approved")action("Disable",false,"secondary");else action("Re-enable",true,"primary");
   item.append(info,actions);list.append(item);
 }
}
async function reviewCoach(id,record,active){
 if(!adminVerified()||!adminListFresh||adminBusy.has(id)||id===session.uid)return;
 const label=active?"Approve":coachStatus(record)==="pending"?"Decline":"Disable";
 if(!confirm(label+" coach access for "+(record.name||record.email||id)+"?"))return;
 const adminUid=session.uid;adminNotice="";adminBusy.add(id);renderAdmin();
 try{
   const ref=api.doc(db,"coaches",id);
   await api.runTransaction(db,async tx=>{
     const snap=await tx.get(ref);
     if(!snap.exists()||coachStatus(snap.data())!==coachStatus(record))throw Error("Coach access has changed. Refresh and try again.");
     if(!adminVerified()||session.uid!==adminUid)throw Error("Administrator access is unavailable.");
     tx.update(ref,{active,reviewed:true,reviewedAt:api.serverTimestamp(),reviewedBy:adminUid});
   });
   if(session?.uid===adminUid)adminNotice="Coach access updated.";
 }catch(err){if(session?.uid===adminUid)adminNotice="Unable to update coach access. Refresh and try again."}
 finally{adminBusy.delete(id);renderAdmin()}
}
el("admin-tab").onclick=()=>setView("admin");
el("coach-search").addEventListener("input",renderAdmin);
document.querySelectorAll("[data-coach-filter]").forEach(b=>b.onclick=()=>{adminFilter=b.dataset.coachFilter;document.querySelectorAll("[data-coach-filter]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));renderAdmin()});
el("share-registration").onclick=async()=>{
 if(!adminVerified())return;
 const url=new URL(location.href);url.search="";url.searchParams.set("register","1");
 try{if(navigator.share)await navigator.share({title:"Upward coach registration",url:url.href});else if(navigator.clipboard){await navigator.clipboard.writeText(url.href);adminNotice="Registration link copied.";renderAdmin()}else window.prompt("Copy this registration link:",url.href)}
 catch(err){if(err.name!=="AbortError")window.prompt("Copy this registration link:",url.href)}
};

el("parent-tab").onclick=()=>{closeTeam();setView("parent")};el("coach-tab").onclick=()=>setView("coach");
el("team-search").addEventListener("input",()=>{if(chosenTeam)closeTeam();else renderDirectory()});
el("team-grade").onchange=()=>{if(chosenTeam)closeTeam();else renderDirectory()};
document.querySelectorAll("[data-sport]").forEach(b=>b.onclick=()=>{parentSport=b.dataset.sport;document.querySelectorAll("[data-sport]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));if(chosenTeam)closeTeam();else renderDirectory()});
renderDirectory();renderFamily();
const linkedTeam=new URLSearchParams(location.search).get("team");
if(linkedTeam){const p=teams.find(p=>p[4].toLowerCase()===linkedTeam.toLowerCase());if(p)openTeam(p);else setView("home")}else setView("home");

render();
const registrationLink=new URLSearchParams(location.search).get("register")==="1";
if(registrationLink)setView("coach");
boot().then(()=>{if(registrationLink&&connected){const stop=api.onAuthStateChanged(auth,user=>{stop();if(!user)openRegistration();else setView("coach")})}});
