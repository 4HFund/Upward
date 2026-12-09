import {firebaseConfig} from "./firebase-config.js";

const TZ="America/New_York";
const SATURDAY_START=9; // Saturday full-day opening hour, adjustable
const END_HOUR=21;
const SEASON_START="2026-12-14"; // First practice week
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
let selected=today<parseKey(SEASON_START)?parseKey(SEASON_START):today;
let session=null, auth=null, db=null, api=null, unsubscribe=null;
let bookings=new Map(),holds=new Map(), coaches=new Map(), admins=new Map();
let activeSlot=null;
let connected=false, authKnown=false, roleReady={coach:false,admin:false}, live={slots:false,holds:false,rules:false}, dataListeners=[], serviceError="", busy=false;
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
const practicesFor=d=>dateKey(d)>="2026-12-15"&&dateKey(d)<="2027-03-05"?practiceRows.filter(p=>p[0]===d.getDay()):[];
function exactTime(h){return ((Math.floor(h)+11)%12+1)+":"+pad(Math.round((h%1)*60))+(h<12?" AM":" PM")}
function slotInfo(d,h){
 const date=dateKey(d),id=keySlot(d,h),weekday=d.getDay();
 if(date>=GAME_START&&date<=SEASON_END&&weekday===6)return {type:"blocked",title:"Game day",detail:"Saturday gym reserved for Upward games",fixed:true};
 if(date<SEASON_START||date>SEASON_END)return {type:"blocked",title:"Outside season",detail:"Bookings are not open for this date"};
 const assigned=practicesFor(d).filter(p=>p[1]===h&&p[2].startsWith("Gym"));
 if(assigned.length)return {type:"blocked",title:"Scheduled practice",detail:assigned.map(p=>p[4]+" ("+p[2]+", "+p[3]+")").join(" · "),fixed:true,practice:true};
 const confirmedOpen=(weekday===1&&h===17)||(weekday===3&&(h===18||h===19));
 if(!confirmedOpen)return {type:"blocked",title:weekday===0||weekday===6||(weekday===3&&h===20)?"Unavailable":"Occupied",detail:weekday===0||weekday===6||(weekday===3&&h===20)?"Pending schedule confirmation":"Scheduled practice",fixed:true};
 if(!liveReady())return {type:"unverified",title:"Not verified",detail:"Sign in and connect to check live availability",fixed:true};
 const specific=bookings.get(id);
 if(specific)return {type:specific.kind==="block"?"blocked":"reserved",title:specific.kind==="block"?"Unavailable":specific.team||"Reserved",detail:specific.kind==="block"?(specific.reason||"Blocked by coordinator"):(specific.coach||"Coach"),id,record:specific};
 const weekly=holds.get(weekday+"_"+pad(h));
 if(weekly?.active)return {type:"blocked",title:weekly.team||"Scheduled practice",detail:weekly.coach||"Recurring practice",weekly:true};
 if(isPast(d,h))return {type:"blocked",title:"Past time",detail:"This time has already started or passed",fixed:true};
 return {type:"open",title:"Available",detail:"Open for a one-hour reservation · shared gym slot"};
}
function render(){
 const start=dateAdd(selected,-selected.getDay()),end=dateAdd(start,6);
 el("week-label").textContent=format(start,{month:"short",day:"numeric"})+" – "+format(end,{month:"short",day:"numeric",year:"numeric"});
 el("days").replaceChildren();
 for(let i=0;i<7;i++){const d=dateAdd(start,i),button=document.createElement("button");button.className="day"+(dateKey(d)===dateKey(selected)?" active":"")+(dateKey(d)===dateKey(today)?" today":"");button.innerHTML="<span>"+weekdays[i]+"</span><b>"+d.getDate()+"</b>";button.setAttribute("aria-label",names[i]+", "+format(d,{month:"long",day:"numeric"}));button.onclick=()=>{selected=d;render()};el("days").append(button)}
 el("slots").replaceChildren();
 const startHour=selected.getDay()===6?SATURDAY_START:17;
 for(let hour=startHour;hour<END_HOUR;hour++){
   const slot=slotInfo(selected,hour),line=document.createElement("div");line.className="slot";
   const meta=document.createElement("div"),heading=document.createElement("strong"),detail=document.createElement("small");
   heading.textContent=timeLabel(hour);detail.textContent=slot.type==="open"?"Available":slot.practice?slot.detail:slot.title+" · "+slot.detail;meta.append(heading,detail);
   const actions=document.createElement("div");actions.className="slot-actions";
   const status=document.createElement("span");status.className="status "+(slot.type==="open"?"open":slot.type==="reserved"||slot.practice?"taken":"closed");status.textContent=slot.type==="open"?"OPEN":slot.type==="reserved"?"RESERVED":slot.type==="unverified"?"CHECK STATUS":slot.practice?"PRACTICE":slot.title==="Game day"?"GAME DAY":slot.title==="Occupied"?"OCCUPIED":"UNAVAILABLE";actions.append(status);
   if(canWrite() && slot.type==="open"){
      const b=document.createElement("button");b.className="btn primary";b.textContent="Reserve";b.onclick=()=>showReservation(selected,hour);actions.append(b);
   }
   if(canWrite() && isAdmin() && !slot.fixed){
      const b=document.createElement("button");b.className="btn secondary";b.textContent=slot.type==="open"?"Block slot":slot.record?"Manage":"Edit weekly hold";b.onclick=()=>adminAction(selected,hour,slot);actions.append(b);
   }else if(canWrite() && slot.record?.uid===session?.uid && slot.type==="reserved"){
      const b=document.createElement("button");b.className="btn secondary";b.textContent="Cancel";b.onclick=()=>cancelBooking(selected,hour,slot.record);actions.append(b);
   }
   line.append(meta,actions);el("slots").append(line);
 }
 let schedule=document.getElementById("season-practices");
 if(!schedule){schedule=document.createElement("section");schedule.id="season-practices";schedule.style.cssText="margin:24px 0;padding:18px;border:1px solid #77888866;border-radius:16px";el("slots").after(schedule)}
 schedule.replaceChildren();
 const heading=document.createElement("h2");heading.textContent="Team schedule";schedule.append(heading);
 for(const sport of ["Basketball","Cheerleading"]){
 const title=document.createElement("h3");title.textContent=sport;schedule.append(title);
 const rows=practicesFor(selected).filter(p=>p[2].startsWith("Gym")===(sport==="Basketball"));
 if(!rows.length){const empty=document.createElement("p");empty.textContent="No scheduled practices";schedule.append(empty)}
 for(const p of rows){const item=document.createElement("div");item.className="slot";const body=document.createElement("div"),name=document.createElement("strong"),detail=document.createElement("small");name.textContent=p[4];detail.textContent=exactTime(p[1])+" – "+exactTime(p[1]+1)+" · "+p[2]+" · "+p[3];body.append(name,detail);item.append(body);schedule.append(item)}
 }
 const games=document.createElement("p");games.textContent=selected.getDay()===6&&dateKey(selected)>=GAME_START&&dateKey(selected)<=SEASON_END?"Game day — matchups and times pending official schedule.":"Game schedule: matchups and times pending official schedule.";schedule.append(games);
 el("whoami").textContent=session?.email||"";
 el("login-button").hidden=!!session||!connected;
 el("logout-button").hidden=!session;
 const message=!ready?"Booking service is not configured.":!connected?(serviceError||"Connecting to the booking service…"):!authKnown?"Checking sign-in…":!session?"Coaches: sign in to view live availability and reserve.":!roleReady.coach||!roleReady.admin?(serviceError||"Checking coach permissions…"):!isCoach()?"Your account is awaiting coordinator approval.":!liveReady()||!navigator.onLine?(serviceError||"Live availability is not verified. Reservations are disabled."):"";
 el("setup-notice").hidden=!message;el("setup-notice").textContent=message;
 setStatus(message?"Booking unavailable until verified":"Live schedule · Coach access");
}
el("previous-week").onclick=()=>{selected=dateAdd(selected,-7);render()};
el("next-week").onclick=()=>{selected=dateAdd(selected,7);render()};
el("login-button").onclick=()=>el("auth-dialog").showModal();
el("logout-button").onclick=async()=>{if(auth)await api.signOut(auth)};
el("auth-form").addEventListener("submit",async e=>{
 e.preventDefault();
 if(e.submitter?.value==="cancel"){el("auth-dialog").close();return}
 if(!connected)return;
 el("auth-error").textContent="";
 try{await api.signInWithEmailAndPassword(auth,e.target.elements.email.value,e.target.elements.password.value);el("auth-dialog").close();e.target.reset()}
 catch(err){el("auth-error").textContent="Unable to sign in. Check your login details."}
});
function showReservation(d,h){
 if(!canWrite()||slotInfo(d,h).type!=="open")return;
 activeSlot={d,h};el("reserve-title").textContent="Reserve practice";el("reserve-details").textContent=format(d,{weekday:"long",month:"long",day:"numeric"})+" · "+timeLabel(h);
 el("reserve-error").textContent="";el("reserve-form").reset();el("reserve-dialog").showModal();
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
  el("reserve-dialog").close();
 }catch(err){el("reserve-error").textContent=err.message||"Reservation could not be saved."}
 finally{busy=false;submit.disabled=false;render()}
});
async function cancelBooking(d,h,record){
 if(!canWrite()||(!isAdmin()&&record.uid!==session.uid))return;
 if(!confirm("Cancel this reservation and reopen the hour?"))return;
 try{await api.deleteDoc(api.doc(db,"slots",keySlot(d,h)))}catch(err){alert("Could not cancel. Please try again.")}
}
async function adminAction(d,h,slot){
 if(!canWrite()||!isAdmin())return;
 if(slot.weekly){
   const id=d.getDay()+"_"+pad(h);
   if(confirm("Remove this weekly practice hold for "+timeLabel(h)+" on "+names[d.getDay()]+"s?")){
     try{await api.deleteDoc(api.doc(db,"holds",id))}catch(err){alert("Could not remove recurring hold.")}
   }
   return;
 }
 const id=keySlot(d,h);
 if(slot.record){
  if(confirm("Remove this reservation or blocked hour?"))try{await api.deleteDoc(api.doc(db,"slots",id))}catch(err){alert("Could not remove this entry.")}
  return;
 }
 const choice=prompt("Type WEEKLY to reserve this hour every "+names[d.getDay()]+", or BLOCK for this date only. Cancel to leave it open.");
 if(!choice)return;
 try{
  if(choice.toUpperCase()==="WEEKLY"){
    const team=prompt("Team / reason for recurring practice:");if(!team?.trim())return;
    await api.setDoc(api.doc(db,"holds",d.getDay()+"_"+pad(h)),{active:true,team:team.trim().slice(0,70),coach:"Assigned weekly practice"});
  }else if(choice.toUpperCase()==="BLOCK"){
    const reason=prompt("Reason for blocking this hour:");if(!reason?.trim())return;
    await api.runTransaction(db,async tx=>{const ref=api.doc(db,"slots",id),snap=await tx.get(ref);if(snap.exists())throw new Error("Already reserved");tx.set(ref,{date:dateKey(d),hour:h,kind:"block",reason:reason.trim().slice(0,100),uid:session.uid,createdAt:api.serverTimestamp()})});
  }
 }catch(err){alert("Unable to save. "+err.message)}
}
function resetData(){dataListeners.forEach(fn=>fn());dataListeners=[];bookings=new Map();holds=new Map();live={slots:false,holds:false,rules:false}}
function syncData(){
 if(!isCoach()||!roleReady.coach||!roleReady.admin){resetData();return}
 if(dataListeners.length)return;
 const uid=session.uid;
 for(const name of ["slots","holds","rules"]){
  const ref=name==="rules"?api.doc(db,"schedulerStatus","launch-v2"):api.collection(db,name);
  dataListeners.push(api.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
    if(session?.uid!==uid)return;
    live[name]=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;
    if(name!=="rules"){const map=new Map();snap.forEach(doc=>map.set(doc.id,doc.data()));if(name==="slots")bookings=map;else holds=map}
    if(liveReady())serviceError="";
    render();
  },err=>{if(session?.uid!==uid)return;live[name]=false;serviceError="Live availability could not be verified. Ask the coordinator to publish the latest Firebase rules, then refresh.";render()}));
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
  resetData();session=user;authKnown=true;unsubscribe=[];coaches=new Map();admins=new Map();roleReady={coach:false,admin:false};serviceError="";
  if(user){
   for(const [collection,role] of [["coaches","coach"],["admins","admin"]]){
    unsubscribe.push(api.onSnapshot(api.doc(db,collection,user.uid),{includeMetadataChanges:true},snap=>{
      if(session?.uid!==user.uid)return;
      const map=new Map(snap.exists()?[[user.uid,snap.data()]]:[]);
      if(role==="coach")coaches=map;else admins=map;
      roleReady[role]=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;syncData();render();
    },err=>{if(session?.uid!==user.uid)return;roleReady[role]=false;serviceError="Unable to verify coach permissions. Refresh or contact the coordinator.";syncData();render()}));
   }
  }
  render();
 },()=>{serviceError="Could not verify sign-in. Refresh to retry.";connected=false;resetData();render()});
 }catch(err){connected=false;serviceError="Could not connect to the reservation service. Bookings are unavailable.";render();console.error(err)}
}
window.addEventListener("offline",render);window.addEventListener("online",render);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){today=easternToday();render();if(chosenTeam)openTeam(chosenTeam)}});

/* Parent directory: published practices are independent of Firebase. */
let parentSport="All", chosenTeam=null;
const teamSport=p=>p[2].startsWith("Gym")?"Basketball":"Cheerleading";
const teams=[...practiceRows].sort((a,b)=>a[4].localeCompare(b[4]));
const parentDate=d=>new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric"}).format(d);
const teamDates=p=>Array.from({length:12},(_,i)=>dateAdd(parseKey("2026-12-13"),p[0]+7*i));
const timeRange=p=>exactTime(p[1])+" – "+exactTime(p[1]+1);
const node=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
function setView(view){
 const coach=view==="coach";
 el("parent-view").hidden=coach;el("coach-view").hidden=!coach;el("system-status").hidden=!coach;
 el("parent-tab").setAttribute("aria-pressed",String(!coach));el("coach-tab").setAttribute("aria-pressed",String(coach));
 if(coach)render();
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
  const arrow=node("span","team-chevron","›");arrow.setAttribute("aria-hidden","true");btn.append(mark,body,arrow);btn.onclick=()=>openTeam(p);list.append(btn);
 }
}
function closeTeam(){
 chosenTeam=null;el("team-detail").hidden=true;el("team-directory").hidden=false;updateParentURL(null);renderDirectory();
}
function openTeam(p){
 chosenTeam=p;updateParentURL(p);el("team-directory").hidden=true;
 const section=el("team-detail");section.hidden=false;section.replaceChildren();
 const back=node("button","back-teams","‹ All matching teams");back.type="button";back.onclick=()=>{closeTeam();el("team-search").focus()};section.append(back);
 const top=node("div","team-detail-top");const type=node("span","kicker",teamSport(p)+" · "+p[3]);const title=node("h2","",p[4]);title.id="team-title";top.append(type,title,node("p","",names[p[0]]+"s · "+timeRange(p)+" · The Foundery – "+p[2]));section.append(top);
 const dates=teamDates(p),next=dates.find(d=>dateKey(d)>dateKey(easternToday())||(dateKey(d)===dateKey(easternToday())&&p[1]+1>easternHour()));
 const nextCard=node("div","next-practice");nextCard.append(node("span","kicker",next?"NEXT SCHEDULED PRACTICE":"SEASON COMPLETE"),node("strong","",next?parentDate(next):"All 12 published practice dates have passed."));if(next)nextCard.append(node("span","",timeRange(p)+" · "+p[2]));section.append(nextCard);
 const actions=node("div","team-actions");const copy=node("button","btn secondary","Share team schedule");copy.type="button";copy.onclick=async()=>{try{if(navigator.share){await navigator.share({title:p[4]+" | Upward schedule",url:location.href})}else if(navigator.clipboard){await navigator.clipboard.writeText(location.href);copy.textContent="Link copied"}else{window.prompt("Copy this team schedule link:",location.href)}}catch(e){if(e.name!=="AbortError")window.prompt("Copy this team schedule link:",location.href)}};actions.append(copy);section.append(actions);
 section.append(node("h3","season-list-heading","Full practice schedule · 12 dates"));
 const list=node("div","practice-date-list");
 dates.forEach((d,i)=>{const item=node("div","practice-date-row"+(next&&dateKey(d)===dateKey(next)?" next-date":""));const date=node("div","date-tile");date.append(node("span","",d.toLocaleDateString("en-US",{month:"short"})),node("b","",String(d.getDate())));const info=node("div","practice-date-info");info.append(node("strong","",parentDate(d)),node("small","",timeRange(p)+" · "+p[2]));const week=node("span","practice-week",["2026-12-24","2026-12-25","2026-12-31","2027-01-01"].includes(dateKey(d))?"Confirm holiday":"Week "+(i+1));item.append(date,info,week);list.append(item)});section.append(list);
}
el("parent-tab").onclick=()=>setView("parent");el("coach-tab").onclick=()=>setView("coach");
el("team-search").addEventListener("input",()=>{if(chosenTeam)closeTeam();else renderDirectory()});
el("team-grade").onchange=()=>{if(chosenTeam)closeTeam();else renderDirectory()};
document.querySelectorAll("[data-sport]").forEach(b=>b.onclick=()=>{parentSport=b.dataset.sport;document.querySelectorAll("[data-sport]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));if(chosenTeam)closeTeam();else renderDirectory()});
renderDirectory();
const linkedTeam=new URLSearchParams(location.search).get("team");
if(linkedTeam){const p=teams.find(p=>p[4].toLowerCase()===linkedTeam.toLowerCase());if(p)openTeam(p)}

render();
boot();
