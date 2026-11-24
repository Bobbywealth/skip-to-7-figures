/* Skip to 7 Figures - funnel behaviour.
   Extracted to an external file so the page can ship a Content-Security-Policy
   without 'unsafe-inline' for scripts. Keep the blocks in their original order:
   the second block reads the answers object and the render function from the first. */

document.documentElement.classList.add('js');
const API='https://admin.skipto7figures.com';

/* ---------- Cloudflare Turnstile (bot protection) ---------- */
const TS_SITEKEY='0x4AAAAAAF-4Gnj0g3OX0_Xe';
let tsWidget=null, tsToken='', tsReady=false, tsFailed=false;
function sf7TurnstileReady(){ tsReady=true; mountTurnstile(); }
/* the Turnstile script is async and can execute BEFORE this deferred file, so its
   onload callback fires with sf7TurnstileReady still undefined and the widget
   never renders - the applicant then waits on a check that can never finish.
   If it is already loaded, run the ready callback ourselves. */
if(window.turnstile) sf7TurnstileReady();
function mountTurnstile(){
  if(tsWidget!==null||!window.turnstile) return;
  const host=document.getElementById('cf-turnstile');
  if(!host||!host.isConnected) return;
  try{
    tsWidget=window.turnstile.render(host,{
      sitekey:TS_SITEKEY,
      size:'flexible',
      callback:(t)=>{ tsToken=t; tsFailed=false; },
      'expired-callback':()=>{ tsToken=''; try{ if(tsWidget!==null) window.turnstile.reset(tsWidget); }catch(e){} },
      'error-callback':()=>{ tsToken=''; tsFailed=true; }
    });
  }catch(e){ tsToken=''; }
}
function resetTurnstile(){
  tsToken=''; tsFailed=false;
  if(window.turnstile && tsWidget!==null){ try{ window.turnstile.reset(tsWidget); }catch(e){} }
}
function destroyTurnstile(){
  tsToken='';
  if(window.turnstile && tsWidget!==null){ try{ window.turnstile.remove(tsWidget); }catch(e){} tsWidget=null; }
}
function waitForTurnstile(ms){
  const started=Date.now();
  return new Promise(resolve=>{
    const tick=()=>{
      if(tsToken) return resolve(true);
      if(Date.now()-started>ms) return resolve(false);
      setTimeout(tick,250);
    };
    tick();
  });
}

/* ---------- visitor id, UTM capture, funnel tracking ---------- */
const UID=(function(){try{let v=localStorage.getItem('sf7_vid');if(!v){v='v'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);localStorage.setItem('sf7_vid',v);}return v;}catch(e){return 'v'+Math.random().toString(36).slice(2,10);}})();
const UTM=(function(){
  try{
    const q=new URLSearchParams(location.search), o={};
    ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid'].forEach(k=>{const v=q.get(k);if(v)o[k]=v;});
    if(Object.keys(o).length){localStorage.setItem('sf7_utm',JSON.stringify(o));return o;}
    const s=localStorage.getItem('sf7_utm');return s?JSON.parse(s):{};
  }catch(e){return {};}
})();
/* An event's name may be read as 'name', 'event_name' or 'event' depending on
   who is listening - Meta's Conversions API calls it 'event_name' and rejects
   an event that carries none. We send all three spellings plus an id, so no
   consumer can ever be told a name is missing. */
function newEventId(prefix){
  try{
    if(window.sf7Pixel&&typeof window.sf7Pixel.newId==='function') return window.sf7Pixel.newId(prefix||'ev');
  }catch(e){}
  return (prefix||'ev')+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
}
function readCookie(name){
  try{
    const hit=document.cookie.split('; ').find(c=>c.indexOf(name+'=')===0);
    return hit?decodeURIComponent(hit.slice(name.length+1)):'';
  }catch(e){ return ''; }
}
function trackEvent(name,data){
  try{
    const u=new URL(API+'/api/track');
    u.searchParams.set('path',location.pathname||'/');
    const body=JSON.stringify({
      name:name,
      event_name:name,
      event:name,
      event_id:(data&&data.event_id)||newEventId(name),
      visitor_id:UID,
      fbp:readCookie('_fbp'),
      fbc:readCookie('_fbc'),
      page_url:location.href,
      data:data||{}
    });
    if(navigator.sendBeacon) navigator.sendBeacon(u.toString(),new Blob([body],{type:'text/plain;charset=UTF-8'}));
  }catch(e){}
}
const questions=[
['capital','How much are you ready to invest for a “Done for you” business built by “Millionaire Keenan Williams”?',['I have little to no money to invest','$5,000–$9,999 (Business built)','$10,000–$24,999 (Done for you business service)','$25,000–$49,999 (Done for you biz with personal guidance)','$50,000–$99,999 (Done for you service + will stay assisting until you make your money back)','$100,000–$250,000 (Business handpicked and promoted by Keenan Williams)','$250,000+ (50/50 business partnership on an existing business or a new business)']],
['timeline','When are you looking to get started?',['Immediately','Within 30 days','Within 1–3 months','Just researching']],
['experience','What is your current experience?',['Complete beginner','Already operating a business','Experienced entrepreneur / investor']],
['interest','What are you most interested in?',['Launching an e-commerce brand','Scaling an existing brand','Done-for-you business services','Exploring a business partnership']],
['decision','Are you the person making the financial decision?',['Yes','With a business partner or spouse','No']]
];
const form=document.querySelector('#application'),
      fields=document.querySelector('#fields'),
      back=document.querySelector('#back'),
      next=document.querySelector('#next'),
      done=document.querySelector('#done'),
      stepEl=document.querySelector('#step'),
      prog=document.querySelector('#progress'),
      rail=document.querySelector('#rail');
let index=0, answers={};
const TOTAL=questions.length+2;

function renderRail(){
  rail.innerHTML=Array.from({length:TOTAL},(_,i)=>'<i class="'+(i<=index?'on':'')+'"></i>').join('');
}
function render(focus=false){
  stepEl.textContent='Step '+(index+1)+' of '+TOTAL;
  prog.max=TOTAL;
  prog.value=index+1;
  renderRail();
  const formErr=document.querySelector('#formError'); if(formErr) formErr.hidden=true;
  back.hidden=index===0;
  next.textContent=index===questions.length+1?'Send application':'Continue';
  if(index===questions.length){
    /* contact step, part 1 of 2: name + email come first */
    destroyTurnstile();
    fields.innerHTML='<fieldset><legend tabindex="-1">How can we reach you?</legend><label class="field"><span>Your name</span><input type="text" name="name" autocomplete="name" placeholder="First and last name" required></label><label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required></label></fieldset>';
    for(const key of ['name','email']) form.elements[key].value=answers[key]||'';
  }else if(index===questions.length+1){
    /* contact step, part 2 of 2: phone, then the application is sent */
    fields.innerHTML='<fieldset><legend tabindex="-1">One last detail</legend><label class="field"><span>Phone number</span><input type="tel" name="phone" autocomplete="tel" inputmode="tel" required></label></fieldset><div id="cf-turnstile" style="margin-top:18px;min-height:0"></div>';
    form.elements.phone.value=answers.phone||'';
    if(window.turnstile) mountTurnstile();
  }else{
    /* leaving the contact step destroys the host div - take the widget with it */
    destroyTurnstile();
    const [key,title,options]=questions[index];
    fields.innerHTML='<fieldset><legend tabindex="-1">'+title+'</legend>'+options.map(option=>'<label class="option"><input type="radio" required name="'+key+'" value="'+option+'" '+(answers[key]===option?'checked':'')+'>'+option+'</label>').join('')+'</fieldset>';
  }
  if(focus){
    fields.querySelector('legend').focus({preventScroll:true});
    if(matchMedia('(max-width:720px)').matches) form.scrollIntoView({block:'start'});
  }
}
function remember(){
  const fd=new FormData(form);
  fd.delete('company'); /* the honeypot is not an answer: it must never count as one */
  Object.assign(answers,Object.fromEntries(fd));
}
let sending=false;
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(sending) return;
  remember();
  if(index<questions.length){
    const q=questions[index][0];
    if(!form.querySelector('input[name="'+q+'"]:checked')){
      const e0=document.querySelector('#formError');
      if(e0){e0.hidden=false;e0.textContent='Please pick an option to keep going.';}
      return;
    }
    index++;render(true);return;
  }
  if(index===questions.length){
    /* contact part 1: check name + email, then move on to the phone step.
       Nothing is sent here - /api/apply requires a valid phone number
       (verified live: it rejects phoneless submissions), so the one and
       only submit happens from the final step below. */
    const errEl=document.querySelector('#formError');
    const nameVal=(form.elements.name?form.elements.name.value:'').trim();
    if(nameVal.length<2){ errEl.hidden=false; errEl.textContent='Please tell us your name so we know who we are replying to.'; return; }
    const emailVal=(form.elements.email?form.elements.email.value:'').trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal)){ errEl.hidden=false; errEl.textContent='Please enter a valid email address so we can reply.'; return; }
    errEl.hidden=true;
    index++;render(true);return;
  }
  sending=true; next.disabled=true; back.disabled=true; next.textContent='Sending…';
  const errEl=document.querySelector('#formError');
  const nameVal=(answers.name||'').trim();
  if(nameVal.length<2){ errEl.hidden=false; errEl.textContent='Please tell us your name so we know who we are replying to.'; sending=false; next.disabled=false; back.disabled=false; next.textContent='Send application'; return; }
  const emailVal=(answers.email||'').trim();
  const phoneVal=(form.elements.phone?form.elements.phone.value:'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal)){ errEl.hidden=false; errEl.textContent='Please enter a valid email address so we can reply.'; sending=false; next.disabled=false; back.disabled=false; next.textContent='Send application'; return; }
  if(phoneVal.replace(/\D/g,'').length<7){ errEl.hidden=false; errEl.textContent='Please enter a phone number we can reach you on.'; sending=false; next.disabled=false; back.disabled=false; next.textContent='Send application'; return; }
  if(window.turnstile && !tsToken){
    if(tsFailed){
      errEl.hidden=false;
      errEl.textContent='The human check failed to load. Please refresh the page and try again.';
      resetTurnstile();
      sending=false; next.disabled=false; back.disabled=false; next.textContent='Send application';
      return;
    }
    next.textContent='Waiting for the human check…';
    errEl.hidden=false;
    errEl.textContent='Almost there — tick the "Verify you are human" box above and your application will send.';
    const okToken=await waitForTurnstile(15000);
    if(!okToken){
      errEl.hidden=false;
      errEl.textContent='The human check did not finish. Tick the "Verify you are human" box above, then press Send application again.';
      resetTurnstile();
      sending=false; next.disabled=false; back.disabled=false; next.textContent='Send application';
      return;
    }
    errEl.hidden=true;
  }
  /* one id for this conversion - the browser pixel event and the server-side
     conversion event share it, so Meta counts the lead once, not twice */
  const leadEventId=newEventId('lead');
  const payload={
    name:nameVal,
    email:emailVal,
    phone:phoneVal,
    company:form.elements.company?form.elements.company.value:'',
    capital:answers.capital,timeline:answers.timeline,experience:answers.experience,
    interest:answers.interest,decision:answers.decision,
    source:'funnel',page_url:location.href,
    visitor_id:UID, ...UTM,
    event_id:leadEventId,
    fbp:readCookie('_fbp'),
    fbc:readCookie('_fbc'),
    cf_turnstile_response:tsToken
  };
  try{
    const ctl=new AbortController(); const tmr=setTimeout(()=>ctl.abort(),25000);
    const res=await fetch(API+'/api/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctl.signal});
    clearTimeout(tmr);
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data.ok) throw new Error(data.error||('request failed ('+res.status+')'));
    errEl.hidden=true;
    try{ localStorage.removeItem('sf7_draft'); }catch(e){}
    resetTurnstile();
    const ref=document.querySelector('#refnum');
    if(ref && data.id){ ref.hidden=false; ref.textContent='Your reference: #'+data.id; }
    const del=document.querySelector('#deletelink');
    if(del && data.delete_token){
      del.hidden=false;
      del.querySelector('a').href='/delete.html#email='+encodeURIComponent(payload.email)+'&token='+encodeURIComponent(data.delete_token);
    }
    answers={};fields.replaceChildren();form.hidden=true;done.hidden=false;done.querySelector('h3').focus();
    /* Meta Pixel: application submitted = a lead. The eventID matches the
       server-side event so Meta counts one conversion, not two. */
    if(window.sf7Pixel&&typeof window.sf7Pixel.track==='function'){ try{ window.sf7Pixel.track('Lead',{},{eventID:leadEventId}); }catch(e){} }
    else if(typeof fbq==='function'){ try{ fbq('track','Lead',{},{eventID:leadEventId}); }catch(e){} }
    /* money is tight: send them straight to the $100 a month program instead
       of booking a call for a build they cannot fund right now */
    const isProgram=payload.capital==='I have little to no money to invest';
    if(isProgram){
      const cb=document.querySelector('#calbook'); if(cb) cb.hidden=true;
      const pb=document.querySelector('#programbook'); if(pb) pb.hidden=false;
      const hint=document.querySelector('#doneCallHint'); if(hint) hint.textContent='Your next step is below.';
    }
    const cal=document.querySelector('#calwrap');
    if(!isProgram&&cal&&!cal.dataset.built){cal.dataset.built='1';
      const summary='Application details:\nCapital: '+(payload.capital||'-')+'\nTimeline: '+(payload.timeline||'-')+'\nExperience: '+(payload.experience||'-')+'\nInterest: '+(payload.interest||'-')+'\nDecision maker: '+(payload.decision||'-')+'\nPhone: '+(payload.phone||'-');
      const cu='https://calendly.com/keenanjordan31/30min?hide_gdpr_banner=1&name='+encodeURIComponent(payload.name||'')+'&email='+encodeURIComponent(payload.email||'')+'&a1='+encodeURIComponent(summary);
      cal.innerHTML='<div class="calendly-inline-widget" data-url="'+cu+'" style="width:100%;min-width:0;height:700px;"></div>';
      const cs=document.createElement('script');cs.src='https://assets.calendly.com/assets/external/widget.js';cs.async=true;document.body.appendChild(cs);
      done.querySelectorAll('a[href*="calendly.com"]').forEach(a=>{a.href=cu;});}
  }catch(err){
    errEl.hidden=false;
    errEl.textContent='We couldn’t send your application — '+((err&&err.name==='AbortError')?'the request timed out':(err&&err.message?err.message:'network error'))+'. Please try again.';
    /* the token may have been spent or expired - get a fresh one for the retry */
    resetTurnstile();
    sending=false; next.disabled=false; back.disabled=false; next.textContent='Send application';
  }
});
back.addEventListener('click',()=>{remember();index--;render(true)});
/* Meta Pixel: fire Schedule when a Calendly booking is actually made.
   The Calendly widget posts calendly.event_scheduled to the parent window. */
window.addEventListener('message',function(e){
  if(e && e.origin==='https://calendly.com' && e.data && e.data.event==='calendly.event_scheduled'){
    const schedId=newEventId('sched');
    if(window.sf7Pixel&&typeof window.sf7Pixel.track==='function'){ try{ window.sf7Pixel.track('Schedule',{},{eventID:schedId}); }catch(err){} }
    else if(typeof fbq==='function'){ try{ fbq('track','Schedule',{},{eventID:schedId}); }catch(err){} }
    /* record it on our side too, so the server can send the matching
       server-side conversion event */
    trackEvent('schedule',{event_id:schedId});
  }
});
document.querySelector('#reset').addEventListener('click',()=>{
  index=0;
  sending=false;
  next.disabled=false;
  next.textContent='Continue';
  form.hidden=false;
  done.hidden=true;
  resetTurnstile();
  render(true);
});
render();
/* fire the apply_start event the first time the form is actually used */
let started=false;
form.addEventListener('focusin',()=>{ if(started) return; started=true; trackEvent('apply_start',{}); },{once:true});

/* editable site copy + page-view tracking (admin dashboard) */
(async()=>{
  try{
    const c=await (await fetch(API+'/api/content')).json();
    if(c&&c.headline){
      const h1=document.querySelector('.hero h1');
      if(h1){
        const i=c.headline.toLowerCase().indexOf('beauty brand');
        if(i>-1) h1.innerHTML=c.headline.slice(0,i)+'<em>'+c.headline.slice(i)+'</em>';
        else h1.textContent=c.headline;
      }
    }
    if(c&&c.subheadline){const el=document.querySelector('.hero .lede');if(el)el.textContent=c.subheadline;}
    if(c&&c.cta_label){document.querySelectorAll('a.btn').forEach(a=>{if(/application/i.test(a.textContent))a.textContent=c.cta_label;});}
    if(c&&c.cost_answer){
      const el=document.querySelector('[data-content="cost_answer"]');
      if(el) el.textContent=c.cost_answer;
    }
    if(c&&c.specialties){
      const parts=c.specialties.split(',').map(s=>s.trim()).filter(Boolean);
      const spans=document.querySelectorAll('.spec span');
      parts.forEach((p,i)=>{if(spans[i])spans[i].textContent=p;});
    }
  }catch(e){}
  try{
    if(!sessionStorage.getItem('sf7_seen')){
      sessionStorage.setItem('sf7_seen','1');
      /* text/plain keeps this a simple request so it never needs a CORS preflight */
      /* a page view is still an event - it carries a name, never an empty body */
      const pvBody=JSON.stringify({name:'view',event_name:'view',event:'view',event_id:newEventId('pv'),visitor_id:UID,fbp:readCookie('_fbp'),fbc:readCookie('_fbc'),page_url:location.href,data:{}});
      navigator.sendBeacon(API+'/api/track?path='+encodeURIComponent(location.pathname||'/'),new Blob([pvBody],{type:'text/plain;charset=UTF-8'}));
    }
  }catch(e){}
})();

/* mobile sticky CTA */
const mobileApply=document.querySelector('.mobile-apply');
const applySection=document.querySelector('#apply');
const inlineApply=[document.querySelector('.hero .btn'),document.querySelector('.mobile-proof-cta')];
function updateMobileApply(){
  const height=window.innerHeight;
  const b=applySection.getBoundingClientRect();
  const formVisible=b.top<height-80&&b.bottom>0;
  const inlineVisible=inlineApply.some(l=>{
    if(!l) return false;
    const r=l.getBoundingClientRect();
    return r.height>0&&r.top>=0&&r.bottom<=height-74;
  });
  mobileApply.hidden=formVisible||inlineVisible;
}
window.addEventListener('scroll',updateMobileApply,{passive:true});
window.addEventListener('resize',updateMobileApply);
updateMobileApply();

/* hero video: muted autoplay. Sound arms only when the visitor interacts with the
   hero itself - a tap anywhere else on the page (e.g. answering the form) must never
   start audio unexpectedly. The sound toggle is the explicit control. */
/* the hero video is 6.7MB - the poster is the LCP, so the video is only
   fetched once the page has painted. A visitor on a slow connection or with
   reduced motion keeps the poster and never downloads it. */
(function lazyHeroVideo(){
  const v=document.getElementById('herovideo');
  if(!v) return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const conn=navigator.connection||{};
  if(reduce||conn.saveData||/2g/.test(String(conn.effectiveType||''))) return;
  let loaded=false;
  const load=()=>{
    if(loaded) return;
    const list=Array.from(v.querySelectorAll('source[data-src]'));
    if(!list.length) return;
    /* pick the file for THIS viewport here, in script. The media attribute on
       a source inside a video is not reliably evaluated against the viewport
       (this video declares width=1280), so a phone was still downloading the
       5.9 MB desktop file instead of the 2.8 MB one. */
    const fallback=list.find(s=>!s.getAttribute('media'))||null;
    const matched=list.find(s=>{const m=s.getAttribute('media');return !!m&&matchMedia(m).matches;})||null;
    const chosen=matched||fallback||list[0];
    list.forEach(s=>{ if(s!==chosen) s.removeAttribute('data-src'); });
    chosen.src=chosen.dataset.src; chosen.removeAttribute('data-src');
    loaded=true;
    v.load();
    const p=v.play();
    if(p&&p.catch) p.catch(()=>{});
  };
  if('requestIdleCallback' in window) requestIdleCallback(load,{timeout:2500});
  else setTimeout(load,1500);
})();

const heroVideo=document.getElementById('herovideo');
const soundToggle=document.getElementById('soundToggle');
let soundWanted=true, audioArmed=false, pendingAudio=false, fadeTimer=null;

function fadeVolumeTo(target,duration){
  if(fadeTimer){clearInterval(fadeTimer);fadeTimer=null;}
  const from=heroVideo.volume, started=performance.now();
  fadeTimer=setInterval(()=>{
    const p=Math.min(1,(performance.now()-started)/duration);
    heroVideo.volume=from+(target-from)*p;
    if(p>=1){clearInterval(fadeTimer);fadeTimer=null;}
  },40);
}
function paintSound(on){
  if(!soundToggle) return;
  soundToggle.classList.toggle('is-on',on);
  soundToggle.setAttribute('aria-pressed',String(on));
  soundToggle.setAttribute('aria-label',on?'Mute video':'Turn sound on');
}
function armAudio(){
  if(audioArmed) return;
  if(!soundWanted) return;
  /* the video may not have loaded yet - remember the tap, do not swallow it */
  pendingAudio=true;
  tryPlayWithSound();
}
/* the audio counts as armed only once the browser has actually played it */
function tryPlayWithSound(){
  if(audioArmed) return;
  heroVideo.volume=0;
  heroVideo.muted=false;
  const p=heroVideo.play();
  if(p&&p.then){
    p.then(()=>{audioArmed=true;pendingAudio=false;fadeVolumeTo(1,1400);paintSound(true);})
     .catch(()=>{heroVideo.muted=true;heroVideo.volume=1;paintSound(false);});
  }else{
    heroVideo.muted=true;heroVideo.volume=1;
  }
}
if(heroVideo){
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduceMotion){
    heroVideo.removeAttribute('autoplay');
    heroVideo.pause();
  }else{
    heroVideo.play().catch(()=>{});
  }
  heroVideo.addEventListener('canplay',()=>{
    if(!reduceMotion) heroVideo.play().catch(()=>{});
    /* a tap that arrived before the video loaded still counts */
    if(pendingAudio&&!audioArmed) tryPlayWithSound();
  });
  if(soundToggle){
    soundToggle.addEventListener('click',()=>{
      audioArmed=true;
      if(heroVideo.muted){
        soundWanted=true;
        heroVideo.volume=0;
        heroVideo.muted=false;
        const p=heroVideo.play();
        if(p&&p.then) p.then(()=>fadeVolumeTo(1,900)).catch(()=>{heroVideo.muted=true;heroVideo.volume=1;});
        else {heroVideo.muted=true;heroVideo.volume=1;}
        paintSound(true);
      }else{
        soundWanted=false;
        heroVideo.muted=true;
        heroVideo.volume=1;
        paintSound(false);
      }
    });
  }
  const heroMedia=heroVideo.closest('figure')||heroVideo;
  ['pointerdown','click'].forEach(evt=>{
    heroMedia.addEventListener(evt,armAudio,{once:true,passive:true});
  });
}

/* header state */
const head=document.querySelector('#head');
function updateHead(){head.classList.toggle('is-scrolled',window.scrollY>24)}
window.addEventListener('scroll',updateHead,{passive:true});
updateHead();

/* scroll reveal */
const io=new IntersectionObserver(entries=>{
  entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}});
},{threshold:0,rootMargin:'0px 0px -40px 0px'});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));

/* testimonial carousel controls */
const track=document.querySelector('#track');
const tprev=document.querySelector('#tprev');
const tnext=document.querySelector('#tnext');
const tcount=document.querySelector('#tcount');
const cards=()=>Array.from(track.querySelectorAll('.tcard'));
function currentIndex(){
  const c=cards(); if(!c.length) return 0;
  const x=track.scrollLeft;
  let best=0,bd=Infinity;
  c.forEach((el,i)=>{const d=Math.abs(el.offsetLeft-x);if(d<bd){bd=d;best=i}});
  return best;
}
function updateCount(){
  const i=currentIndex(),n=cards().length;
  tcount.textContent=String(i+1).padStart(2,'0')+' / '+String(n).padStart(2,'0');
}
function step(dir){
  const c=cards(); if(!c.length) return;
  const i=Math.max(0,Math.min(c.length-1,currentIndex()+dir));
  c[i].scrollIntoView({behavior:'smooth',inline:'start',block:'nearest'});
}
tprev.addEventListener('click',()=>step(-1));
tnext.addEventListener('click',()=>step(1));
track.addEventListener('scroll',()=>{clearTimeout(window.__tc);window.__tc=setTimeout(updateCount,120)},{passive:true});
window.addEventListener('resize',updateCount);
updateCount();



/* ---------- resume a saved application, share, back to top ---------- */
(function(){
  const bar=document.getElementById('resumeBar');
  if(bar){
    let draft=null;
    try{ draft=JSON.parse(localStorage.getItem('sf7_draft')||'null'); }catch(e){}
    if(draft&&draft.at&&Date.now()-draft.at>30*24*3600*1000){ try{ localStorage.removeItem('sf7_draft'); }catch(e){} draft=null; }
    if(draft&&draft.answers&&Object.keys(draft.answers).filter(k=>k!=='company').length){
      bar.hidden=false;
      document.getElementById('resumeYes').addEventListener('click',()=>{
        try{ Object.assign(answers,draft.answers); }catch(e){}
        bar.hidden=true;
        try{
          if(typeof draft.index==='number'){ index=Math.max(0,Math.min(draft.index,questions.length+1)); }
          render(true);
        }catch(e){}
      });
      document.getElementById('resumeNo').addEventListener('click',()=>{
        try{ localStorage.removeItem('sf7_draft'); }catch(e){}
        bar.hidden=true;
      });
    }
    setInterval(()=>{
      try{
        const real=typeof answers!=='undefined'?Object.keys(answers).filter(k=>k!=='company'):[];
        if(real.length) localStorage.setItem('sf7_draft',JSON.stringify({answers:answers,index:(typeof index!=='undefined'?index:0),at:Date.now()}));
        else { try{ localStorage.removeItem('sf7_draft'); }catch(e){} }
      }catch(e){}
    },1500);
  }
  const top=document.getElementById('toTop');
  if(top){
    const onScroll=()=>{ top.classList.toggle('show',window.scrollY>700); };
    window.addEventListener('scroll',onScroll,{passive:true});
    onScroll();
    top.addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));
  }
})();

