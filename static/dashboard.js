const demo = new URLSearchParams(location.search).has('demo');
const $ = id => document.getElementById(id);
const demoKey = 'pulsewatch-demo-v2';
const initialServices = [
  {id:1,name:'Production API',url:'https://api.example.com/health',status:'UP',response_time:.124},
  {id:2,name:'Customer portal',url:'https://portal.example.com',status:'UP',response_time:.238},
  {id:3,name:'Payment gateway',url:'https://payments.example.com/health',status:'DOWN',response_time:null},
  {id:4,name:'Notification service',url:'https://notify.example.com/health',status:'UP',response_time:.087},
  {id:5,name:'Documentation',url:'https://docs.example.com',status:'UP',response_time:.162}
];
let demoServices = initialServices.map(s=>({...s}));
try { if (demo) demoServices = JSON.parse(localStorage.getItem(demoKey)) || demoServices; } catch {}
let services = [], selected = null, history = [], busy = false;
function persist() { try { localStorage.setItem(demoKey, JSON.stringify(demoServices)); } catch {} }
function notify(message, error=false) { $('notice').hidden=false; $('notice').textContent=message; $('notice').classList.toggle('error',error); }
async function api(path, options={}) {
  const response = await fetch(path,{...options,headers:{'Content-Type':'application/json',...options.headers}});
  const data = await response.json().catch(()=>({}));
  if(!response.ok) { const detail=data.detail; throw new Error(typeof detail==='string'?detail:Array.isArray(detail)?detail.map(e=>e.msg).join(' '):'The request failed. Please try again.'); }
  return data;
}
const ms = seconds => Number.isFinite(seconds) ? `${Math.round(seconds*1000)} ms` : '—';
function badge(status) { const span=document.createElement('span'); span.className=`badge ${status.toLowerCase()}`;span.textContent=status==='UP'?'Operational':status==='DOWN'?'Down':'Awaiting check';return span; }
function render() {
  const up=services.filter(s=>s.status==='UP');
  $('total-count').textContent=services.length;
  $('nav-count').textContent=services.length;
  $('up-count').textContent=up.length;
  $('down-count').textContent=services.filter(s=>s.status==='DOWN').length;
  $('up-caption').textContent=services.length?`${services.filter(s=>s.status==='UNKNOWN').length} awaiting first check`:'Add an endpoint to get started';
  const times=up.map(s=>s.response_time).filter(Number.isFinite);
  $('avg-time').textContent=times.length?ms(times.reduce((a,b)=>a+b,0)/times.length):'—';
  const query=$('service-search').value.toLowerCase(), filter=$('status-filter').value;
  const filtered=services.filter(s=>(filter==='all'||s.status===filter)&&`${s.name} ${s.url}`.toLowerCase().includes(query));
  const list=$('service-list');list.replaceChildren();
  if(!filtered.length) { const empty=document.createElement('p');empty.className='empty';empty.textContent=services.length?'No monitors match your filters.':'No monitors yet. Add your first endpoint to start watching.';list.append(empty); }
  filtered.forEach(service=>{
    const row=document.createElement('button');row.className=`service-row ${selected===service.id?'selected':''}`;row.type='button';row.setAttribute('aria-pressed',String(selected===service.id));
    const info=document.createElement('div'),name=document.createElement('strong'),url=document.createElement('small');name.textContent=service.name;url.textContent=service.url;info.append(name,url);
    const result=document.createElement('div');result.className='service-status';const latency=document.createElement('small');latency.textContent=service.status==='DOWN'&&service.response_time==null?'Timed out':ms(service.response_time);result.append(badge(service.status),latency);row.append(info,result);
    row.addEventListener('click',()=>{selected=service.id;render();loadHistory().catch(e=>notify(e.message,true));});list.append(row);
  });
}
function demoHistory(id) {
  const current=demoServices.find(s=>s.id===id); if(!current || current.status==="UNKNOWN") return [];
  const now=Date.now();return Array.from({length:48},(_,i)=>{
    const down=current.status==="DOWN" && i>37;const latency=down?null:.08+id*.02+Math.abs(Math.sin(i*.63+id))*.08+(i===23?.19:0);
    return {id:i+1,service_id:id,status:down?'DOWN':'UP',response_time:latency,checked_at:new Date(now-(47-i)*30000).toISOString()};
  });
}
function svgElement(tag,attributes,text) { const element=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attributes).forEach(([key,value])=>element.setAttribute(key,value));if(text!=null)element.textContent=text;return element; }
function renderChart() {
  const service=services.find(s=>s.id===selected);
  $('chart-title').textContent=service?.name || 'Select a monitor';
  $('selected-latency').textContent=ms(service?.response_time);
  $('uptime').textContent=history.length?`${(history.filter(h=>h.status==='UP').length/history.length*100).toFixed(1)}%`:'—';
  $('selected-url').textContent=service?.url || 'Choose a service';
  if(service) $('selected-url').href=service.url;else $('selected-url').removeAttribute('href');
  $('check-now').disabled=!service;$('remove-monitor').disabled=!service;
  $('checks-caption').textContent=service?`${service.name} · Most recent checks`:'Select a monitor to inspect its history';
  const holder=$('history-chart');holder.replaceChildren();
  if(!history.length) { const empty=document.createElement('p');empty.className='empty';empty.textContent=service?'No checks yet. Run a check or wait for the next scheduled interval.':'Select a monitor to see response times.';holder.append(empty); }
  else {
    const svg=svgElement('svg',{viewBox:'0 0 720 190',preserveAspectRatio:'none'});
    const max=Math.max(.1,...history.map(h=>h.response_time || 0))*1.2;
    for(let i=0;i<4;i++){const y=15+i*45;svg.append(svgElement('line',{x1:40,x2:710,y1:y,y2:y,stroke:'#263142','stroke-width':1}));svg.append(svgElement('text',{x:0,y:y+4,fill:'#71849e','font-size':11},Math.round(max*(1-i/3)*1000)));}
    const points=history.map((h,i)=>({x:40+i/Math.max(1,history.length-1)*670,y:150-(h.response_time||0)/max*135,valid:Number.isFinite(h.response_time)}));
    let path='',pen=false;points.forEach(p=>{if(!p.valid){pen=false;return;}path+=`${pen?'L':'M'}${p.x.toFixed(1)},${p.y.toFixed(1)} `;pen=true;});
    svg.append(svgElement('path',{d:path,fill:'none',stroke:'#82adff','stroke-width':2.5,'stroke-linejoin':'round'}));
    points.forEach((p,i)=>{if(!p.valid)return;const dot=svgElement('circle',{cx:p.x,cy:p.y,r:2,fill:'#b7ceff'});dot.append(svgElement('title',{},`${history[i].checked_at}: ${ms(history[i].response_time)}`));svg.append(dot);});
    for(let i=0;i<3;i++){const h=history[Math.round(i*(history.length-1)/2)];const time=h.checked_at.includes('T')?new Date(h.checked_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',timeZone:'UTC'}):h.checked_at;svg.append(svgElement('text',{x:40+i*335,y:180,fill:'#71849e','font-size':11,'text-anchor':i===2?'end':'start'},time));}
    holder.append(svg);
  }
  const rows=$('recent-checks');rows.replaceChildren();
  if(!history.length){const row=rows.insertRow();const cell=row.insertCell();cell.colSpan=3;cell.className='empty';cell.textContent='No check history yet.';}
  [...history].reverse().slice(0,5).forEach(check=>{const row=rows.insertRow();const when=check.checked_at.includes('T')?new Date(check.checked_at).toLocaleString([], {timeZone:'UTC'}):check.checked_at;row.insertCell().textContent=when;row.insertCell().append(badge(check.status));row.insertCell().textContent=ms(check.response_time);});
}
async function loadHistory() {
  const id=selected;
  const data=id==null?[]:demo?demoHistory(id):await api(`/services/${id}/history?limit=120`);
  if(selected!==id)return;history=data;renderChart();
}
async function refresh() {
  if(busy)return;busy=true;$('refresh').disabled=true;
  try {services=demo?demoServices.map(s=>({...s})):await api('/services');if(!services.some(s=>s.id===selected))selected=services[0]?.id ?? null;render();await loadHistory();$('last-updated').textContent=`Updated ${new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`;}
  catch(error){notify(`Could not refresh monitors. ${error.message}`,true);$('last-updated').textContent='Connection interrupted';}
  finally{busy=false;$('refresh').disabled=false;}
}
$('add-monitor').addEventListener('click',()=>{$('form-error').textContent='';$('monitor-dialog').showModal();});
$('close-dialog').addEventListener('click',()=>$('monitor-dialog').close());
$('monitor-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,submit=form.querySelector('[type=submit]');submit.disabled=true;$('form-error').textContent='';
  try {const name=form.elements.name.value.trim(),url=new URL(form.elements.url.value.trim());if(!name||!['http:','https:'].includes(url.protocol))throw new Error('Enter a name and an HTTP or HTTPS URL.');
    let service;if(demo){if(demoServices.some(s=>s.url===url.href))throw new Error('This URL is already being monitored.');service={id:Math.max(0,...demoServices.map(s=>s.id))+1,name,url:url.href,status:'UNKNOWN',response_time:null};demoServices.push(service);persist();}else service=await api('/services',{method:'POST',body:JSON.stringify({name,url:url.href})});
    selected=service.id;form.reset();$('monitor-dialog').close();await refresh();notify(`${name} added. Run a check to get its first result.`);
  }catch(error){$('form-error').textContent=error.message;}finally{submit.disabled=false;}
});
$('check-now').addEventListener('click',async()=>{const id=selected;$('check-now').disabled=true;try{if(demo){const service=demoServices.find(s=>s.id===id);service.status='UP';service.response_time=.136;persist();}else await api(`/services/${id}/check`,{method:'POST'});await refresh();notify('Check complete.');}catch(error){notify(error.message,true);}finally{$('check-now').disabled=selected==null;}});
$('remove-monitor').addEventListener('click',async()=>{const service=services.find(s=>s.id===selected);if(!service||!confirm(`Remove ${service.name} and its check history?`))return;try{if(demo){demoServices=demoServices.filter(s=>s.id!==service.id);persist();}else await api(`/services/${service.id}`,{method:'DELETE'});selected=null;await refresh();notify('Monitor removed.');}catch(error){notify(error.message,true);}});
$('service-search').addEventListener('input',render);$('status-filter').addEventListener('change',render);$('refresh').addEventListener('click',refresh);
$('demo-banner').hidden=!demo;if(demo){document.querySelector('footer a').hidden=true;document.querySelector('.brand').href='./?demo=1';}
refresh();setInterval(()=>{if(!document.hidden)refresh();},10000);
