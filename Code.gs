/* Google Calendar backend. Setup:
1. In Google Calendar create "Cafe Bookings"; copy its Calendar ID (Settings) into CAL_ID.
2. Paste this file into a new project at script.google.com.
3. Deploy > New deployment > Web app. Execute as: Me. Access: Anyone. Approve permissions.
4. Paste the /exec URL into API in booking.html. */
const CAL_ID='shivammishracs224@gmail.com';
const CAP={Console:6,VR:3,PC:10,'Squad Pod':2,'Esports Row':1}; // keep in step with booking.html
const DUR={Console:[1,2,3,8],VR:[1,2,3],PC:[1,2,3,8],'Squad Pod':[3],'Esports Row':[2]};
const CLOSED_DAY=1; // Monday (0 = Sunday)
const isClosedDay=d=>new Date(d+'T12:00Z').getUTCDay()===CLOSED_DAY;
const at=(d,h)=>Date.parse(d+'T00:00:00+05:30')+h*36e5;
const out=o=>ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const jsonp=(o,callback)=>{
  const safe=/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback||'')?callback:'callback';
  return ContentService.createTextOutput(safe+'('+JSON.stringify(o)+')').setMimeType(ContentService.MimeType.JAVASCRIPT);
};
const cal=()=>{
  const named=CalendarApp.getCalendarById(CAL_ID);
  if(named) return named;

  const calendars=CalendarApp.getAllCalendars();
  const cafe=calendars.find(c=>c.getName().toLowerCase().includes('cafe'));
  if(cafe) return cafe;

  const shared=calendars.find(c=>c.getId()===CAL_ID);
  if(shared) return shared;

  const defaultCalendar=CalendarApp.getDefaultCalendar();
  if(defaultCalendar) return defaultCalendar;

  throw Error('No accessible Google Calendar found. Share a calendar with '+CAL_ID+' and redeploy.');
};
const events=d=>{
  try {
    return cal().getEvents(new Date(at(d,0)),new Date(at(d,26))).map(e=>({
      zone:e.getTitle().split(' | ')[0],
      start:e.getStartTime().getTime(),
      end:e.getEndTime().getTime()
    }));
  } catch (err) {
    throw Error('Could not read the calendar: '+err.message);
  }
};
function createBooking(data){
  const lock=LockService.getScriptLock(); lock.waitLock(10000);
  try{
    const {zone,date,hour,dur,name,phone}=data;
    if(isClosedDay(date)) return {ok:false,error:'The cafe is closed on Mondays'};
    const [o,c]=[0,5,6].includes(new Date(date+'T12:00Z').getUTCDay())?[10,25]:[11,23];
    const s=at(date,hour), end=s+dur*36e5;
    if(!CAP.hasOwnProperty(zone)||!DUR[zone].includes(dur)||!Number.isInteger(hour)||hour<o||hour+dur>c||!(s>Date.now()&&s<Date.now()+15*864e5)||!name||!/^[0-9+ ]{10,15}$/.test(phone))
      return {ok:false,error:'Invalid booking details'};
    const ev=events(date);
    for(let h=hour;h<hour+dur;h++)
      if(ev.filter(x=>x.zone===zone&&x.start<at(date,h+1)&&x.end>at(date,h)).length>=CAP[zone]) return {ok:false,error:'That time was just taken'};
    cal().createEvent(zone+' | '+String(name).slice(0,40),new Date(s),new Date(end),{description:'Phone: '+phone});
    return {ok:true};
  } finally { lock.releaseLock(); }
}
function doGet(e){
  try {
    if(e.parameter.action==='book'){
      const data={
        zone:e.parameter.zone,
        date:e.parameter.date,
        hour:Number(e.parameter.hour),
        dur:Number(e.parameter.dur),
        name:e.parameter.name,
        phone:e.parameter.phone
      };
      const result=createBooking(data);
      return e.parameter.callback?jsonp(result,e.parameter.callback):out(result);
    }
    const payload={busy:events(e.parameter.date)};
    return e.parameter.callback?jsonp(payload,e.parameter.callback):out(payload);
  } catch (err) {
    const payload={ok:false,error:err.message||'Calendar request failed'};
    return e.parameter.callback?jsonp(payload,e.parameter.callback):out(payload);
  }
}
function doPost(e){
  const lock=LockService.getScriptLock(); lock.waitLock(10000);
  try{
    let data;
    try {
      data=JSON.parse(e.postData && e.postData.contents ? e.postData.contents : '{}');
    } catch (_) {
      data=Object.assign({}, e.parameter);
      data.hour=Number(data.hour);
      data.dur=Number(data.dur);
    }
    const {zone,date,hour,dur,name,phone}=data;
    if(isClosedDay(date)) return out({ok:false,error:'The cafe is closed on Mondays'});
    const [o,c]=[0,5,6].includes(new Date(date+'T12:00Z').getUTCDay())?[10,25]:[11,23];
    const s=at(date,hour), end=s+dur*36e5;
    if(!CAP.hasOwnProperty(zone)||!DUR[zone].includes(dur)||!Number.isInteger(hour)||hour<o||hour+dur>c||!(s>Date.now()&&s<Date.now()+15*864e5)||!name||!/^[0-9+ ]{10,15}$/.test(phone))
      return out({ok:false,error:'Invalid booking details'});
    const ev=events(date);
    for(let h=hour;h<hour+dur;h++)
      if(ev.filter(x=>x.zone===zone&&x.start<at(date,h+1)&&x.end>at(date,h)).length>=CAP[zone]) return out({ok:false,error:'That time was just taken'});
    cal().createEvent(zone+' | '+String(name).slice(0,40),new Date(s),new Date(end),{description:'Phone: '+phone});
    return out({ok:true});
  } finally { lock.releaseLock(); }
}
