'use strict';

/* ── Utils ── */
const $  = (s,c=document) => c.querySelector(s);
const $$ = (s,c=document) => [...c.querySelectorAll(s)];
const fmt = n => n == null ? '—' : Number(n).toLocaleString('en-US', {maximumFractionDigits:2});
const pct = v => v == null ? '—' : (parseFloat(v)*100).toFixed(1) + '%';

async function api(url, opts={}) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/* ── Toast ── */
function toast(msg, type='info', dur=4000) {
  const icons = { success:'fa-check-circle', error:'fa-circle-xmark', info:'fa-circle-info', warn:'fa-triangle-exclamation' };
  const cols  = { success:'#16a34a', error:'#dc2626', info:'#2563eb', warn:'#d97706' };
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.innerHTML = `<i class="fa-solid ${icons[type]||icons.info} toast__icon" style="color:${cols[type]||cols.info}"></i><span>${msg}</span>`;
  $('#toast-container').prepend(el);
  setTimeout(() => { el.style.opacity='0'; el.style.transition='.25s'; setTimeout(()=>el.remove(),300); }, dur);
}

/* ── Navigation ── */
const PAGE_TITLES = {
  dashboard: 'Overview',
  dataset:   'Dataset',
  model:     'Model',
  predict:   'Predict',
  charts:    'Charts',
  logs:      'Application Logs',
};

function navigate(sec) {
  $$('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.section === sec));
  $$('.section').forEach(s => s.classList.remove('active'));
  const el = $(`#section-${sec}`);
  if (el) el.classList.add('active');
  const title = $('#page-title');
  if (title) title.textContent = PAGE_TITLES[sec] || sec;
  if (sec === 'logs')    refreshLogs();
  if (sec === 'charts')  loadFullCharts();
  if (sec === 'dataset') refreshPrevUploads();
}
$$('.nav-link').forEach(b => b.addEventListener('click', () => navigate(b.dataset.section)));

/* ── Polling ── */
const State = { features:[], charts:{}, modelTrained:false, pollTimer:null };

function startPolling() {
  if (State.pollTimer) return;
  State.pollTimer = setInterval(pollStatus, 3000);
  pollStatus();
}
function stopPolling() { clearInterval(State.pollTimer); State.pollTimer = null; }

async function pollStatus() {
  try {
    const d  = await api('/api/status');
    const ds = d.pipeline?.dataset || {};
    const ml = d.pipeline?.model   || {};
    const ch = d.pipeline?.charts  || {};

    const loaded  = ds.status === 'Loaded';
    const trained = ml.is_trained === true;

    // Sidebar status
    const dot = $('#sidebar-dot');
    const lbl = $('#sidebar-status');
    if (trained) {
      dot.classList.add('status-dot--online');
      lbl.textContent = 'Model ready';
    } else if (d.is_initializing) {
      lbl.textContent = 'Training…';
    }

    // Top bar badge
    const badge = $('#topbar-badge');
    if (trained) {
      badge.textContent = 'Ready';
      badge.className   = 'badge badge--green';
    } else if (d.is_initializing) {
      badge.textContent = 'Training…';
      badge.className   = 'badge badge--amber';
    }

    if (loaded) {
      // KPIs
      const r = fmt(ds.rows || 0);
      $('#kpi-rows').textContent    = r;
      $('#kpi-cols').textContent    = ds.columns ?? '—';
      $('#kpi-mem').textContent     = ds.memory_usage || '—';
      $('#kpi-missing').textContent = fmt(ds.missing_values);
      // topbar
      const tdn = $('#topbar-ds-name');
      if (tdn) tdn.textContent = ds.dataset_name || '—';
      populateDatasetMeta(ds);
    }

    if (trained) {
      State.modelTrained = true;
      State.features     = ml.features || [];
      State.charts       = ch;
      const metrics = ml.metrics || {};
      const acc  = metrics.accuracy  ? pct(metrics.accuracy)  : (metrics.r2_score != null ? metrics.r2_score.toFixed(3) : '—');
      const prec = metrics.precision ? pct(metrics.precision) : (metrics.rmse != null ? metrics.rmse.toFixed(3) : '—');
      $('#kpi-accuracy').textContent  = acc;
      $('#kpi-precision').textContent = prec;
      const kt = $('#kpi-task');
      if (kt) kt.textContent = ml.task_type || 'Model metric';
      populateModelSection(ml, metrics);
      buildPredictForm(State.features);
      loadCharts(ch);
      if (!d.is_initializing) stopPolling();
    }
  } catch(e) { console.warn('Poll error:', e); }
}

/* ── Dataset Meta ── */
function populateDatasetMeta(ds) {
  const set = (id, v) => { const e=$(id); if(e) e.textContent = v || '—'; };
  set('#ds-name',     ds.dataset_name);
  set('#ds-type',     ds.file_type);
  set('#ds-rows',     fmt(ds.rows));
  set('#ds-cols',     ds.columns);
  set('#ds-mem',      ds.memory_usage);
  set('#ds-missing',  fmt(ds.missing_values));
  set('#ds-modified', ds.last_modified);
  set('#ds-source',   ds.handle === 'uploaded' ? 'User Upload' : 'KaggleHub (pilkwang/rogii-model-package)');

  const sb = $('#ds-status-badge');
  if (sb) {
    sb.textContent = ds.status || '—';
    sb.className   = `badge ${ds.status === 'Loaded' ? 'badge--green' : 'badge--amber'}`;
  }

  // Column tags
  const cols  = ds.column_names || [];
  const dtypes = ds.dtypes || {};
  const wrap  = $('#col-tags');
  if (wrap) wrap.innerHTML = cols.map(c => {
    const dtype = dtypes[c] || '';
    const isNum = dtype.includes('float') || dtype.includes('int');
    return `<span class="col-tag" title="${c}: ${dtype}">${c}&nbsp;<small style="color:#94a3b8">${isNum?'#':'Aa'}</small></span>`;
  }).join('');
}

/* ── Model Section ── */
function populateModelSection(ml, metrics) {
  const set = (id, v) => { const e=$(id); if(e) e.textContent = v || '—'; };
  set('#m-task',       (ml.task_type||'').charAt(0).toUpperCase()+(ml.task_type||'').slice(1));
  set('#m-target',     ml.target_column);
  set('#m-feat-count', (ml.features||[]).length);

  const ml_el = $('#metrics-list');
  if (ml_el) ml_el.innerHTML = Object.entries(metrics).map(([k, v]) =>
    `<div class="metric-row">
       <span class="metric-row__key">${k.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}</span>
       <span class="metric-row__val">${typeof v === 'number' ? v.toFixed(4) : v}</span>
     </div>`
  ).join('');

  const ft = $('#feature-tags');
  if (ft) ft.innerHTML = (ml.features||[]).map(f =>
    `<span class="col-tag">${f}</span>`
  ).join('');
}

/* ── Charts ── */
function setChart(id, src) {
  const wrap = $(id);
  if (!wrap) return;
  if (!src) {
    wrap.innerHTML = `<div class="no-data"><i class="fa-regular fa-image"></i> Not available</div>`;
    return;
  }
  wrap.innerHTML = `<img src="/static/${src}?t=${Date.now()}" alt="Chart">`;
}

function loadCharts(ch) {
  setChart('#wrap-heatmap', ch.correlation_heatmap);
  setChart('#wrap-dist',    ch.target_distribution);
  setChart('#wrap-fi',      ch.feature_importance);
}

function loadFullCharts() {
  if (!State.modelTrained) return;
  api('/api/model').then(d => {
    const ch = d.charts || {};
    setChart('#wrap-heatmap-full', ch.correlation_heatmap);
    setChart('#wrap-dist-full',    ch.target_distribution);
    setChart('#wrap-fi-full',      ch.feature_importance);
    loadCharts(ch);
  }).catch(() => {});
}

async function regenCharts() {
  toast('Regenerating charts…', 'info');
  try {
    await api('/api/retrain', { method:'POST' });
    setTimeout(() => {
      api('/api/model').then(d => { loadCharts(d.charts||{}); loadFullCharts(); toast('Charts regenerated.', 'success'); });
    }, 5000);
  } catch { toast('Regeneration failed.', 'error'); }
}
$('#btn-regen-heat')?.addEventListener('click', regenCharts);
$('#btn-regen-dist')?.addEventListener('click', regenCharts);
$('#btn-regen-all')?.addEventListener('click',  regenCharts);

/* ── Predict Form ── */
function buildPredictForm(features) {
  const grid = $('#form-fields');
  if (!grid) return;
  if (!features.length) {
    grid.innerHTML = '<p style="color:#94a3b8;font-size:.82rem;">No features loaded yet. Wait for model to finish training.</p>';
    return;
  }
  grid.innerHTML = features.map(f => `
    <div class="form-field">
      <label for="pf-${f}">${f}</label>
      <input id="pf-${f}" name="${f}" type="number" step="any" placeholder="Enter value" data-feature="${f}">
    </div>`).join('');
}

$('#btn-sample')?.addEventListener('click', () => {
  $$('.form-field input[data-feature]').forEach(i => { i.value = (Math.random()*100).toFixed(3); });
});
$('#btn-clear-form')?.addEventListener('click', () => {
  $$('.form-field input').forEach(i => i.value = '');
  $('#result-card')?.classList.add('hidden');
});

$('#predict-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const payload = {};
  $$('.form-field input[data-feature]').forEach(i => { payload[i.dataset.feature] = parseFloat(i.value) || 0; });
  const btn = $('#btn-predict');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Running…';
  try {
    const d = await api('/api/predict', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify(payload)
    });
    const res = d.result || {};
    const rc = $('#result-card');
    rc.classList.remove('hidden');
    $('#result-value').textContent = res.prediction ?? '—';
    const rb = $('#result-target-badge');
    if (rb) rb.textContent = res.target_column || 'Output';
    const pr = $('#result-proba');
    if (pr) {
      if (res.probabilities) {
        pr.innerHTML = Object.entries(res.probabilities).map(([cls, p]) =>
          `<span><strong>${cls}</strong>: ${(p*100).toFixed(1)}%</span>`).join(' &nbsp;·&nbsp; ');
      } else { pr.innerHTML = ''; }
    }
    toast('Prediction complete.', 'success');
  } catch(e) {
    toast(`Prediction failed: ${e.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-bolt"></i> Run Prediction';
  }
});

/* ── Retrain ── */
$('#btn-retrain')?.addEventListener('click', async () => {
  try {
    await api('/api/retrain', { method:'POST' });
    toast('Retraining started in background.', 'info');
    startPolling();
  } catch { toast('Retrain failed.', 'error'); }
});

/* ── Logs ── */
async function refreshLogs() {
  try {
    const d = await api('/api/logs');
    const lines = d.lines || [];
    const q = $('#log-search')?.value.toLowerCase() || '';
    const filtered = q ? lines.filter(l => l.toLowerCase().includes(q)) : lines;
    const con = $('#log-console');
    if (!con) return;
    con.innerHTML = filtered.map(l => {
      const cls = l.includes('ERROR') ? 'log-line--error'
                : l.includes('WARN')  ? 'log-line--warn'
                : l.includes('INFO')  ? 'log-line--info' : '';
      return `<div class="log-line ${cls}">${l}</div>`;
    }).join('');
    con.scrollTop = con.scrollHeight;
  } catch {}
}
$('#btn-refresh-logs')?.addEventListener('click', refreshLogs);
$('#btn-scroll-bottom')?.addEventListener('click', () => {
  const c = $('#log-console'); if(c) c.scrollTop = c.scrollHeight;
});
$('#log-search')?.addEventListener('input', () => refreshLogs());

/* ── Previous Uploads ── */
async function refreshPrevUploads() {
  try {
    const d = await api('/api/uploads');
    const files = d.files || [];
    const wrap = $('#prev-uploads');
    if (!wrap) return;
    if (!files.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = `
      <div class="uploads-prev">
        <div class="uploads-prev__label">Previous Uploads</div>
        <div class="uploads-list">
          ${files.map(f => `
            <div class="upload-item">
              <span class="upload-item__name">
                <i class="fa-solid fa-file-lines"></i>${f.filename}
              </span>
              <span class="upload-item__meta">${f.size_kb} KB · ${f.modified}</span>
            </div>`).join('')}
        </div>
      </div>`;
  } catch {}
}

/* ── File Upload ── */
function setupUpload() {
  const dz    = $('#drop-zone');
  const inp   = $('#file-input');
  const prog  = $('#upload-progress');
  const fill  = $('#progress-fill');
  const pctEl = $('#progress-pct');
  const inner = $('#drop-inner');

  if (!dz) return;

  ['dragenter','dragover'].forEach(ev => dz.addEventListener(ev, e => {
    e.preventDefault(); dz.classList.add('drag-over');
  }));
  ['dragleave','drop'].forEach(ev => dz.addEventListener(ev, () => dz.classList.remove('drag-over')));
  dz.addEventListener('drop', e => { e.preventDefault(); const f=e.dataTransfer.files[0]; if(f) upload(f); });
  inp.addEventListener('change', () => { if(inp.files[0]) upload(inp.files[0]); });

  async function upload(file) {
    inner.classList.add('hidden');
    prog.classList.remove('hidden');
    fill.style.width = '0%'; pctEl.textContent = '0%';

    const fd = new FormData();
    fd.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.upload.addEventListener('progress', e => {
      if (e.lengthComputable) {
        const p = Math.round(e.loaded / e.total * 100);
        fill.style.width = p + '%';
        pctEl.textContent = p + '%';
      }
    });
    xhr.onload = () => {
      inner.classList.remove('hidden');
      prog.classList.add('hidden');
      fill.style.width = '0%';
      inp.value = '';
      if (xhr.status === 200) {
        const res = JSON.parse(xhr.responseText);
        toast(`"${res.filename}" uploaded — ${fmt(res.rows)} rows detected. Retraining…`, 'success', 6000);
        State.modelTrained = false;
        startPolling(); refreshPrevUploads();
      } else {
        let msg = 'Upload failed.';
        try { msg = JSON.parse(xhr.responseText).message || msg; } catch {}
        toast(msg, 'error');
      }
    };
    xhr.onerror = () => {
      inner.classList.remove('hidden'); prog.classList.add('hidden');
      toast('Network error during upload.', 'error');
    };
    xhr.send(fd);
  }
}
setupUpload();

/* ── Init ── */
window.addEventListener('DOMContentLoaded', () => {
  navigate('dashboard');
  startPolling();
  refreshPrevUploads();
});
