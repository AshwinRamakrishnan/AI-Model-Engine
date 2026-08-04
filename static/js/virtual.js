/* ══════════════════════════════════════════════════════════
   AI NEURAL ENGINE — VIRTUAL WORLD JAVASCRIPT
   Three.js Neural Network + Radar + Wave + Full Dashboard
   ══════════════════════════════════════════════════════════ */
'use strict';

/* ─── Utils ─── */
const $ = (s,c=document)=>c.querySelector(s);
const $$= (s,c=document)=>[...c.querySelectorAll(s)];
const fmt = n => n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const pct = v => v==null?'—':(parseFloat(v)*100).toFixed(1)+'%';
async function api(url,opts={}){
  const r=await fetch(url,opts);
  if(!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/* ══════════════════════════════════════════════════════════
   THREE.JS NEURAL NETWORK BACKGROUND
   ══════════════════════════════════════════════════════════ */
(function initNeural(){
  const canvas = $('#neural-canvas');
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.setSize(window.innerWidth,window.innerHeight);
  renderer.setClearColor(0x000000,0);

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60,window.innerWidth/window.innerHeight,0.1,1000);
  camera.position.set(0,0,120);

  /* ── Particle nodes ── */
  const N = 200;
  const positions = new Float32Array(N*3);
  const nodeData  = [];
  for(let i=0;i<N;i++){
    const r = 80+Math.random()*60;
    const θ = Math.random()*Math.PI*2;
    const φ = Math.random()*Math.PI;
    positions[i*3]   = r*Math.sin(φ)*Math.cos(θ);
    positions[i*3+1] = r*Math.sin(φ)*Math.sin(θ);
    positions[i*3+2] = r*Math.cos(φ);
    nodeData.push({vx:(Math.random()-.5)*.06,vy:(Math.random()-.5)*.06,vz:(Math.random()-.5)*.04});
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const pm = new THREE.PointsMaterial({size:1.6,color:0x00f5ff,transparent:true,opacity:.6,sizeAttenuation:true});
  const points = new THREE.Points(pg,pm);
  scene.add(points);

  /* ── Connection lines ── */
  const linePositions = [];
  const DIST_THR = 40;
  function updateLines(){
    linePositions.length=0;
    const pos = pg.attributes.position.array;
    for(let i=0;i<N;i++){
      for(let j=i+1;j<N;j++){
        const dx=pos[i*3]-pos[j*3],dy=pos[i*3+1]-pos[j*3+1],dz=pos[i*3+2]-pos[j*3+2];
        const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if(d<DIST_THR){
          linePositions.push(pos[i*3],pos[i*3+1],pos[i*3+2]);
          linePositions.push(pos[j*3],pos[j*3+1],pos[j*3+2]);
        }
      }
    }
    return linePositions;
  }

  const lg = new THREE.BufferGeometry();
  const lm = new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0x6600ff,transparent:true,opacity:.12}));
  scene.add(lm);

  /* ── Animate ── */
  let t=0;
  function animate(){
    requestAnimationFrame(animate);
    t+=.004;
    const pos=pg.attributes.position.array;
    for(let i=0;i<N;i++){
      pos[i*3]  +=nodeData[i].vx;
      pos[i*3+1]+=nodeData[i].vy;
      pos[i*3+2]+=nodeData[i].vz;
      // soft sphere boundary
      const r=Math.sqrt(pos[i*3]**2+pos[i*3+1]**2+pos[i*3+2]**2);
      if(r>140){nodeData[i].vx*=-.9;nodeData[i].vy*=-.9;nodeData[i].vz*=-.9}
    }
    pg.attributes.position.needsUpdate=true;

    const lp = updateLines();
    const la = new Float32Array(lp);
    lg.setAttribute('position',new THREE.BufferAttribute(la,3));

    // slow rotation
    scene.rotation.y = t*0.12;
    scene.rotation.x = Math.sin(t*0.08)*0.15;

    pm.opacity = .45+Math.sin(t*1.2)*.15;
    renderer.render(scene,camera);
  }
  animate();

  window.addEventListener('resize',()=>{
    camera.aspect=window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth,window.innerHeight);
  });
})();

/* ══════════════════════════════════════════════════════════
   SPLASH LOADER
   ══════════════════════════════════════════════════════════ */
(function splash(){
  const fill = $('#splash-fill');
  const pct  = $('#splash-pct');
  let p=0;
  const iv = setInterval(()=>{
    p = Math.min(p+(Math.random()*6+2),95);
    fill.style.width=p+'%';
    pct.textContent=Math.round(p)+'%';
  },120);
  setTimeout(()=>{
    clearInterval(iv);
    fill.style.width='100%';pct.textContent='100%';
    setTimeout(()=>$('#splash').classList.add('done'),400);
  },2000);
})();

/* ══════════════════════════════════════════════════════════
   HUD CLOCK
   ══════════════════════════════════════════════════════════ */
function updateClock(){
  const n=new Date();
  const pad=v=>String(v).padStart(2,'0');
  $('#hud-clock').textContent=`${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
  $('#hud-date').textContent=n.toLocaleDateString('en-US',{weekday:'short',year:'numeric',month:'short',day:'numeric'}).toUpperCase();
}
updateClock(); setInterval(updateClock,1000);

/* ══════════════════════════════════════════════════════════
   MINI NEURAL ACTIVITY GRAPH (sidebar canvas)
   ══════════════════════════════════════════════════════════ */
(function miniGraph(){
  const c=$('#mini-graph');if(!c)return;
  const ctx=c.getContext('2d');
  const vals=Array.from({length:40},()=>Math.random()*30+5);
  function drawMini(){
    ctx.clearRect(0,0,c.width,c.height);
    ctx.beginPath();
    vals.forEach((v,i)=>{
      const x=(i/vals.length)*c.width;
      const y=c.height-v;
      i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
    });
    ctx.strokeStyle='rgba(0,245,255,.6)';ctx.lineWidth=1.5;ctx.stroke();
    // glow fill
    ctx.lineTo(c.width,c.height);ctx.lineTo(0,c.height);ctx.closePath();
    const grad=ctx.createLinearGradient(0,0,0,c.height);
    grad.addColorStop(0,'rgba(0,245,255,.25)');grad.addColorStop(1,'rgba(0,245,255,0)');
    ctx.fillStyle=grad;ctx.fill();

    vals.shift();vals.push(Math.random()*35+5);
    requestAnimationFrame(drawMini);
  }
  drawMini();
})();

/* ══════════════════════════════════════════════════════════
   RADAR CHART (hero canvas)
   ══════════════════════════════════════════════════════════ */
let radarData=[.7,.85,.6,.9,.75,.55];
(function radar(){
  const c=$('#radar-canvas');if(!c)return;
  const ctx=c.getContext('2d');
  const cx=c.width/2,cy=c.height/2,R=85;
  const labels=['Acc','Prec','F1','AUC','Rec','R²'];
  let angle=0;
  function drawRadar(){
    ctx.clearRect(0,0,c.width,c.height);
    const N=labels.length;
    // grid rings
    for(let r=1;r<=4;r++){
      ctx.beginPath();
      for(let i=0;i<N;i++){
        const a=(i/N)*Math.PI*2-Math.PI/2;
        const x=cx+Math.cos(a)*(R/4)*r;
        const y=cy+Math.sin(a)*(R/4)*r;
        i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
      }
      ctx.closePath();
      ctx.strokeStyle='rgba(0,245,255,.08)';ctx.lineWidth=1;ctx.stroke();
    }
    // spokes
    for(let i=0;i<N;i++){
      const a=(i/N)*Math.PI*2-Math.PI/2;
      ctx.beginPath();ctx.moveTo(cx,cy);
      ctx.lineTo(cx+Math.cos(a)*R,cy+Math.sin(a)*R);
      ctx.strokeStyle='rgba(0,245,255,.12)';ctx.lineWidth=1;ctx.stroke();
    }
    // data polygon
    const d=radarData.map((v,i)=>{
      const a=(i/N)*Math.PI*2-Math.PI/2+angle;
      return[cx+Math.cos(a)*R*v,cy+Math.sin(a)*R*v];
    });
    ctx.beginPath();d.forEach(([x,y],i)=>i===0?ctx.moveTo(x,y):ctx.lineTo(x,y));
    ctx.closePath();
    ctx.strokeStyle='rgba(0,245,255,.9)';ctx.lineWidth=1.5;ctx.stroke();
    const grad=ctx.createRadialGradient(cx,cy,0,cx,cy,R);
    grad.addColorStop(0,'rgba(0,245,255,.3)');grad.addColorStop(1,'rgba(191,0,255,.05)');
    ctx.fillStyle=grad;ctx.fill();
    // dots
    d.forEach(([x,y])=>{
      ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);
      ctx.fillStyle='#00f5ff';ctx.fill();
    });
    // labels
    for(let i=0;i<N;i++){
      const a=(i/N)*Math.PI*2-Math.PI/2;
      const lx=cx+Math.cos(a)*(R+14),ly=cy+Math.sin(a)*(R+14);
      ctx.font='600 9px Orbitron,sans-serif';
      ctx.fillStyle='rgba(0,245,255,.6)';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(labels[i],lx,ly);
    }
    angle+=.003;
    requestAnimationFrame(drawRadar);
  }
  drawRadar();
})();

/* ══════════════════════════════════════════════════════════
   RESULT WAVE ANIMATION
   ══════════════════════════════════════════════════════════ */
function animateResultWave(){
  const c=$('#result-wave');if(!c)return;
  const ctx=c.getContext('2d');
  let t=0;
  function draw(){
    ctx.clearRect(0,0,c.width,c.height);
    ctx.beginPath();
    for(let x=0;x<c.width;x++){
      const y=c.height/2+Math.sin((x*.02)+t)*12+Math.sin((x*.04)+t*1.3)*6;
      x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
    }
    const grad=ctx.createLinearGradient(0,0,c.width,0);
    grad.addColorStop(0,'rgba(0,245,255,0)');
    grad.addColorStop(.5,'rgba(0,245,255,.8)');
    grad.addColorStop(1,'rgba(191,0,255,0)');
    ctx.strokeStyle=grad;ctx.lineWidth=2;ctx.stroke();
    t+=.05;requestAnimationFrame(draw);
  }
  draw();
}

/* ══════════════════════════════════════════════════════════
   TOAST
   ══════════════════════════════════════════════════════════ */
function toast(msg,type='info',dur=4500){
  const icons={success:'fa-check-circle',error:'fa-circle-xmark',info:'fa-circle-info',warn:'fa-triangle-exclamation'};
  const cols={success:'#00ff88',error:'#ff2d6b',info:'#00f5ff',warn:'#ffb800'};
  const el=document.createElement('div');
  el.className=`toast-holo toast-holo--${type}`;
  el.innerHTML=`<i class="fa-solid ${icons[type]||icons.info}" style="color:${cols[type]||cols.info}"></i><span>${msg}</span>`;
  $('#toast-wrap').prepend(el);
  setTimeout(()=>{el.style.opacity='0';el.style.transform='translateX(120%)';el.style.transition='.3s';setTimeout(()=>el.remove(),350)},dur);
}

/* ══════════════════════════════════════════════════════════
   NAVIGATION
   ══════════════════════════════════════════════════════════ */
let currentSection='dashboard';
function navigate(sec){
  currentSection=sec;
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.section===sec));
  $$('.vp-section').forEach(s=>{s.classList.remove('active')});
  const el=$(`#section-${sec}`);if(el)el.classList.add('active');
  if(sec==='logs') refreshLogs();
  if(sec==='charts') loadFullCharts();
  if(sec==='dataset') refreshPrevUploads();
}
$$('.nav-item').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.section)));

/* ══════════════════════════════════════════════════════════
   STATE & POLLING
   ══════════════════════════════════════════════════════════ */
const State={features:[],charts:{},modelTrained:false,pollTimer:null};

function startPolling(){
  if(State.pollTimer)return;
  State.pollTimer=setInterval(pollStatus,3000);
  pollStatus();
}
function stopPolling(){clearInterval(State.pollTimer);State.pollTimer=null}

async function pollStatus(){
  try{
    const d=await api('/api/status');
    const ds=d.pipeline?.dataset||{};
    const ml=d.pipeline?.model||{};
    const ch=d.pipeline?.charts||{};

    const loaded=ds.status==='Loaded';
    const trained=ml.is_trained===true;

    // Status pill
    const pill=$('#nav-stat-pill');
    const dot=$('#stat-dot');
    const lbl=$('#stat-label');
    if(trained){pill.classList.add('hud-stat--online');dot.style.background='var(--c-green)';lbl.textContent='ONLINE · READY'}
    else if(d.is_initializing){lbl.textContent='TRAINING…'}

    if(loaded){
      // Hero & KPIs
      const rn=fmt(ds.rows||0);
      const cn=ds.columns||0;
      const mem=ds.memory_usage||'—';
      const miss=fmt(ds.missing_values||0);
      $('#h-dataset-name').textContent=(ds.dataset_name||'DATASET').toUpperCase();
      $('#h-rows').textContent=rn;$('#h-cols').textContent=cn;$('#h-mem').textContent=mem;
      $('#kpi-v-rows').textContent=rn;$('#kpi-v-cols').textContent=cn;
      $('#kpi-v-mem').textContent=mem;$('#kpi-v-miss').textContent=miss;
      populateDatasetMeta(ds);
    }

    if(trained){
      State.modelTrained=true;State.features=ml.features||[];State.charts=ch;
      const metrics=ml.metrics||{};
      const acc=metrics.accuracy?pct(metrics.accuracy):(metrics.r2_score!=null?metrics.r2_score.toFixed(3):'—');
      const prec=metrics.precision?pct(metrics.precision):(metrics.rmse!=null?metrics.rmse.toFixed(3):'—');
      $('#h-acc').textContent=acc;$('#kpi-v-acc').textContent=acc;$('#kpi-v-prec').textContent=prec;
      $('#h-task-tag').textContent=(ml.task_type||'ML').toUpperCase();
      // update KPI bars
      if(metrics.accuracy){const p=Math.round(parseFloat(metrics.accuracy)*100);$('#kpi-4 .kpi-holo__fill').style.width=p+'%'}
      if(metrics.precision){const p=Math.round(parseFloat(metrics.precision)*100);$('#kpi-5 .kpi-holo__fill').style.width=p+'%'}
      // radar
      if(metrics.accuracy)radarData[0]=parseFloat(metrics.accuracy)||.7;
      if(metrics.precision)radarData[1]=parseFloat(metrics.precision)||.7;
      populateModelSection(ml,metrics);
      buildPredictForm(State.features);
      loadCharts(ch);
      if(!d.is_initializing)stopPolling();
    }
  }catch(e){console.warn('Poll:',e)}
}

/* ══════════════════════════════════════════════════════════
   POPULATE DATASET META
   ══════════════════════════════════════════════════════════ */
function populateDatasetMeta(ds){
  const set=(id,v)=>{const el=$(id);if(el)el.textContent=v||'—'};
  set('#ds-name',ds.dataset_name);set('#ds-type',ds.file_type);
  set('#ds-rows',fmt(ds.rows));set('#ds-cols',ds.columns);
  set('#ds-mem',ds.memory_usage);set('#ds-missing',fmt(ds.missing_values));
  set('#ds-modified',ds.last_modified);
  set('#ds-source',ds.handle==='uploaded'?'USER UPLOAD':'KAGGLEHUB · pilkwang/rogii-model-package');
  const st=$('#ds-status-tag');if(st){st.textContent=ds.status||'—';st.className=`tag${ds.status==='Loaded'?' tag--pulse':''}`}
  // columns
  const cols=ds.column_names||[];
  const wrap=$('#col-stream');if(!wrap)return;
  wrap.innerHTML=cols.map(c=>`<span class="col-chip">${c}</span>`).join('');
}

/* ══════════════════════════════════════════════════════════
   POPULATE MODEL SECTION
   ══════════════════════════════════════════════════════════ */
function populateModelSection(ml,metrics){
  const set=(id,v)=>{const el=$(id);if(el)el.textContent=v||'—'};
  set('#m-task',(ml.task_type||'').toUpperCase());
  set('#m-target',ml.target_column);
  set('#m-feat-count',(ml.features||[]).length);
  // metrics chips
  const ms=$('#metrics-stream');
  if(ms)ms.innerHTML=Object.entries(metrics).map(([k,v])=>
    `<div class="metric-chip"><span class="metric-chip__k">${k.toUpperCase()}</span><span class="metric-chip__v">${typeof v==='number'?v.toFixed(4):v}</span></div>`
  ).join('');
  // feature tags
  const ft=$('#feature-stream');
  if(ft)ft.innerHTML=(ml.features||[]).map(f=>`<span class="feat-tag">${f}</span>`).join('');
}

/* ══════════════════════════════════════════════════════════
   CHARTS
   ══════════════════════════════════════════════════════════ */
function setChart(wrapId,src){
  const wrap=$(wrapId);if(!wrap)return;
  if(!src){wrap.innerHTML=`<div class="no-data"><i class="fa-solid fa-ban"></i> NOT AVAILABLE</div>`;return}
  wrap.innerHTML=`<img src="/static/${src}?t=${Date.now()}" alt="Chart" loading="lazy">`;
}
function loadCharts(ch){
  setChart('#wrap-heatmap',ch.correlation_heatmap);
  setChart('#wrap-dist',ch.target_distribution);
  setChart('#wrap-fi',ch.feature_importance);
}
function loadFullCharts(){
  if(!State.modelTrained)return;
  api('/api/model').then(d=>{
    const ch=d.charts||{};State.charts=ch;
    setChart('#wrap-heatmap-full',ch.correlation_heatmap);
    setChart('#wrap-dist-full',ch.target_distribution);
    setChart('#wrap-fi-full',ch.feature_importance);
    loadCharts(ch);
  }).catch(()=>{});
}
async function regenCharts(){
  toast('REGENERATING CHARTS…','info');
  try{
    await api('/api/retrain',{method:'POST'});
    setTimeout(()=>api('/api/model').then(d=>{loadCharts(d.charts||{});loadFullCharts();toast('CHARTS REGENERATED ✓','success')}),5000);
  }catch{toast('REGENERATION FAILED','error')}
}
$('#btn-regen-heat')?.addEventListener('click',regenCharts);
$('#btn-regen-dist')?.addEventListener('click',regenCharts);
$('#btn-regen-all')?.addEventListener('click',regenCharts);

/* ══════════════════════════════════════════════════════════
   PREDICT FORM
   ══════════════════════════════════════════════════════════ */
function buildPredictForm(features){
  const g=$('#form-fields');if(!g)return;
  if(!features.length){g.innerHTML='<p style="color:var(--c-muted);font-family:var(--font-mono);font-size:.72rem">NO FEATURES LOADED YET.</p>';return}
  g.innerHTML=features.map(f=>`
    <div class="predict-field">
      <label for="pf-${f}">${f}</label>
      <input id="pf-${f}" name="${f}" type="number" step="any" placeholder="0.00" data-feature="${f}">
    </div>`).join('');
}
$('#btn-sample')?.addEventListener('click',()=>{
  $$('.predict-field input[data-feature]').forEach(i=>{i.value=(Math.random()*100).toFixed(3)});
});
$('#btn-clear-form')?.addEventListener('click',()=>{
  $$('.predict-field input').forEach(i=>i.value='');
  $('#result-holo')?.classList.add('hidden');
});
$('#predict-form')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const payload={};
  $$('.predict-field input[data-feature]').forEach(i=>{payload[i.dataset.feature]=parseFloat(i.value)||0});
  const btn=$('#btn-predict');
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> PROCESSING…';
  try{
    const d=await api('/api/predict',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const res=d.result||{};
    const rh=$('#result-holo');rh.classList.remove('hidden');
    $('#result-value').textContent=res.prediction??'—';
    $('#result-target').textContent=`TARGET: ${res.target_column||'OUTPUT'}`;
    const pr=$('#result-proba');
    if(res.probabilities)pr.innerHTML=Object.entries(res.probabilities).map(([c,p])=>`<span><strong>${c}</strong>: ${(p*100).toFixed(1)}%</span>`).join(' · ');
    else pr.innerHTML='';
    animateResultWave();
    toast('PREDICTION COMPLETE ✓','success');
  }catch(e){toast(`PREDICTION FAILED: ${e.message}`,'error')}
  finally{btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-bolt"></i> EXECUTE PREDICTION'}
});

/* ══════════════════════════════════════════════════════════
   RETRAIN
   ══════════════════════════════════════════════════════════ */
$('#btn-retrain')?.addEventListener('click',async()=>{
  try{await api('/api/retrain',{method:'POST'});toast('RETRAINING STARTED…','info');startPolling()}
  catch{toast('RETRAIN FAILED','error')}
});

/* ══════════════════════════════════════════════════════════
   LOGS
   ══════════════════════════════════════════════════════════ */
async function refreshLogs(){
  try{
    const d=await api('/api/logs');
    const lines=d.lines||[];
    const q=($('#log-search')?.value||'').toLowerCase();
    const filtered=q?lines.filter(l=>l.toLowerCase().includes(q)):lines;
    const term=$('#log-terminal');if(!term)return;
    term.innerHTML=filtered.map(l=>{
      const cls=l.includes('ERROR')?'log-line--error':l.includes('WARN')?'log-line--warn':l.includes('INFO')?'log-line--info':'';
      return `<div class="log-line ${cls}">${l}</div>`;
    }).join('');
    term.scrollTop=term.scrollHeight;
  }catch{}
}
$('#btn-refresh-logs')?.addEventListener('click',refreshLogs);
$('#btn-scroll-bottom')?.addEventListener('click',()=>{const t=$('#log-terminal');if(t)t.scrollTop=t.scrollHeight});
$('#log-search')?.addEventListener('input',()=>refreshLogs());

/* ══════════════════════════════════════════════════════════
   FILE UPLOAD
   ══════════════════════════════════════════════════════════ */
async function refreshPrevUploads(){
  try{
    const d=await api('/api/uploads');
    const files=d.files||[];
    const wrap=$('#prev-uploads');if(!wrap)return;
    if(!files.length){wrap.innerHTML='';return}
    wrap.innerHTML=`<div style="font-family:var(--font-mono);font-size:.58rem;color:var(--c-muted);letter-spacing:.1em;margin-bottom:.5rem;margin-top:1rem;">PREVIOUS UPLOADS</div>
      <div class="uploads-list">${files.map(f=>`
        <div class="upload-item">
          <span class="upload-item__name"><i class="fa-solid fa-file-lines" style="color:var(--c-cyan);margin-right:.5rem"></i>${f.filename}</span>
          <span>${f.size_kb} KB · ${f.modified}</span>
        </div>`).join('')}</div>`;
  }catch{}
}

function setupDropZone(){
  const dz=$('#drop-zone'),inp=$('#file-input'),prog=$('#upload-progress'),inner=$('#drop-inner');
  const circle=$('#prog-circle'),pctEl=$('#upload-pct');
  const CIRC=213.6;

  ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drag-over')}));
  ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,()=>dz.classList.remove('drag-over')));
  dz.addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f)uploadFile(f)});
  inp.addEventListener('change',()=>{if(inp.files[0])uploadFile(inp.files[0])});

  async function uploadFile(file){
    inner.classList.add('hidden');prog.classList.remove('hidden');
    circle.style.strokeDashoffset=CIRC;pctEl.textContent='0%';

    const fd=new FormData();fd.append('file',file);
    const xhr=new XMLHttpRequest();xhr.open('POST','/api/upload');
    xhr.upload.addEventListener('progress',e=>{
      if(e.lengthComputable){
        const p=e.loaded/e.total;
        circle.style.strokeDashoffset=CIRC*(1-p);
        pctEl.textContent=Math.round(p*100)+'%';
      }
    });
    xhr.onload=()=>{
      inner.classList.remove('hidden');prog.classList.add('hidden');
      inp.value='';
      if(xhr.status===200){
        const res=JSON.parse(xhr.responseText);
        toast(`✓ ${res.filename} UPLOADED · ${fmt(res.rows)} ROWS DETECTED · RETRAINING…`,'success',7000);
        State.modelTrained=false;startPolling();refreshPrevUploads();
      }else{
        let msg='UPLOAD FAILED';
        try{msg=JSON.parse(xhr.responseText).message||msg}catch{}
        toast(msg,'error');
      }
    };
    xhr.onerror=()=>{inner.classList.remove('hidden');prog.classList.add('hidden');toast('NETWORK ERROR','error')};
    xhr.send(fd);
  }
}
setupDropZone();

/* ══════════════════════════════════════════════════════════
   THEME TOGGLE (light mode adjusts opacity)
   ══════════════════════════════════════════════════════════ */
let lightMode=false;
$('#theme-toggle')?.addEventListener('click',()=>{
  lightMode=!lightMode;
  document.body.style.filter=lightMode?'invert(1) hue-rotate(180deg)':'';
  toast(lightMode?'LIGHT MODE ACTIVE':'DARK MODE ACTIVE','info',2000);
});

/* ══════════════════════════════════════════════════════════
   INIT
   ══════════════════════════════════════════════════════════ */
window.addEventListener('DOMContentLoaded',()=>{
  startPolling();
  refreshPrevUploads();
});
