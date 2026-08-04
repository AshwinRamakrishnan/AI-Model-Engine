/* ── app.js — AI Model Engine Premium Dashboard ── */
'use strict';

/* ════════════════════════════════════════════════
   STATE
   ════════════════════════════════════════════════ */
const State = {
  initDone:     false,
  modelTrained: false,
  taskType:     null,
  features:     [],
  charts:       {},
  currentSection: 'dashboard',
  pollTimer:    null,
  theme:        localStorage.getItem('theme') || 'dark',
};

/* ════════════════════════════════════════════════
   UTILITIES
   ════════════════════════════════════════════════ */
const $ = (s, ctx = document) => ctx.querySelector(s);
const $$ = (s, ctx = document) => [...ctx.querySelectorAll(s)];
const fmt = n => n == null ? '—' : Number(n).toLocaleString('en-US', {maximumFractionDigits:2});
const pct = v => v == null ? '—' : (parseFloat(v)*100).toFixed(1)+'%';

async function fetchJSON(url, opts = {}) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/* ════════════════════════════════════════════════
   THEME
   ════════════════════════════════════════════════ */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  $('#theme-icon').className = theme === 'dark' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
  localStorage.setItem('theme', theme);
}
applyTheme(State.theme);
$('#theme-toggle').addEventListener('click', () => {
  State.theme = State.theme === 'dark' ? 'light' : 'dark';
  applyTheme(State.theme);
});

/* ════════════════════════════════════════════════
   TOAST
   ════════════════════════════════════════════════ */
function toast(msg, type = 'info', dur = 4000) {
  const icons = { success:'fa-check-circle', error:'fa-circle-xmark', info:'fa-circle-info', warn:'fa-triangle-exclamation' };
  const colors= { success:'var(--green)', error:'var(--rose)', info:'var(--cyan)', warn:'var(--amber)' };
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.innerHTML = `<i class="fa-solid ${icons[type]||icons.info}" style="color:${colors[type]||colors.info}"></i><span>${msg}</span>`;
  $('#toast-container').prepend(el);
  setTimeout(() => { el.style.opacity='0'; el.style.transform='translateX(110%)'; el.style.transition='.3s'; setTimeout(()=>el.remove(),350); }, dur);
}

/* ════════════════════════════════════════════════
   SIDEBAR NAVIGATION
   ════════════════════════════════════════════════ */
function navigate(section) {
  State.currentSection = section;
  $$('.sidebar__item').forEach(b => b.classList.toggle('sidebar__item--active', b.dataset.section === section));
  $$('.section').forEach(s => s.classList.add('hidden'));
  $(`#section-${section}`).classList.remove('hidden');
  if (section === 'logs') refreshLogs();
  if (section === 'charts') loadChartSection();
  if (section === 'dataset') refreshPrevUploads();
}
$$('.sidebar__item').forEach(b => b.addEventListener('click', () => navigate(b.dataset.section)));

/* ════════════════════════════════════════════════
   POLL PIPELINE STATUS
   ════════════════════════════════════════════════ */
function startPolling() {
  if (State.pollTimer) return;
  State.pollTimer = setInterval(pollStatus, 3000);
  pollStatus();  // immediate first call
}
function stopPolling() {
  clearInterval(State.pollTimer);
  State.pollTimer = null;
}

async function pollStatus() {
  try {
    const d = await fetchJSON('/api/status');
    const p = d.pipeline || {};
    const ds = p.dataset || {};
    const ml = p.model   || {};
    const ch = p.charts  || {};

    const dataLoaded  = ds.status === 'Loaded';
    const modelTrained = ml.is_trained === true;

    // Update nav badge
    const badge = $('#nav-init-badge');
    if (d.is_initializing) {
      badge.textContent = 'Initialising…';
      badge.style.color = '';
    } else if (modelTrained) {
      badge.textContent = 'Ready';
      badge.style.color = 'var(--green)';
    }

    // Health pill
    const pill = $('#nav-health-pill');
    pill.classList.toggle('status-pill--online', modelTrained);
    $('#nav-health-text').textContent = modelTrained ? 'Online · Ready' : (d.is_initializing ? 'Training…' : 'Standby');

    // Dataset KPIs
    if (dataLoaded) {
      const rows = ds.rows ?? 0;
      const cols = ds.columns ?? 0;
      const mem  = ds.memory_usage ?? '—';
      const miss = ds.missing_values ?? '—';
      $('#kpi-rows').textContent = fmt(rows);
      $('#kpi-cols').textContent = cols;
      $('#kpi-mem').textContent  = mem;
      $('#kpi-missing').textContent = fmt(miss);
      $('#hp-rows').textContent  = fmt(rows);
      $('#hp-dataset').textContent = ds.dataset_name || '—';
      // dataset section
      populateDatasetMeta(ds);
    }

    // Model KPIs
    if (modelTrained) {
      State.modelTrained = true;
      State.taskType     = ml.task_type || 'unknown';
      State.features     = ml.features  || [];
      State.charts       = ch;

      $('#hp-model').textContent = ml.task_type || 'ML';
      const metrics = ml.metrics || {};
      $('#kpi-accuracy').textContent  = metrics.accuracy  ? pct(metrics.accuracy)  : (metrics.r2_score ? metrics.r2_score.toFixed(3) : '—');
      $('#kpi-precision').textContent = metrics.precision ? pct(metrics.precision) : (metrics.rmse      ? metrics.rmse.toFixed(3)      : '—');

      populateModelSection(ml, metrics);
      buildPredictForm(State.features);
      loadCharts(ch);

      if (!d.is_initializing) stopPolling();
    }

  } catch(e) {
    console.warn('Poll error', e);
  }
}

/* ════════════════════════════════════════════════
   POPULATE DATASET METADATA
   ════════════════════════════════════════════════ */
function populateDatasetMeta(ds) {
  $('#ds-name').textContent     = ds.dataset_name || '—';
  $('#ds-type').textContent     = ds.file_type    || '—';
  $('#ds-rows').textContent     = fmt(ds.rows);
  $('#ds-cols').textContent     = ds.columns;
  $('#ds-mem').textContent      = ds.memory_usage  || '—';
  $('#ds-missing').textContent  = fmt(ds.missing_values);
  $('#ds-modified').textContent = ds.last_modified || '—';
  $('#ds-source').textContent   = ds.handle === 'uploaded' ? 'User Upload' : 'KaggleHub (pilkwang/rogii-model-package)';

  const sp = $('#ds-status-pill');
  sp.textContent = ds.status || '—';
  sp.className = `pill ${ds.status === 'Loaded' ? 'pill--green' : 'pill--amber'}`;

  // Column tags
  const cols  = ds.column_names || [];
  const dtypes = ds.dtypes || {};
  const wrap  = $('#columns-list');
  wrap.innerHTML = cols.map(c => {
    const dtype = dtypes[c] || '';
    const isNum = dtype.includes('float') || dtype.includes('int');
    return `<span class="col-tag" title="${c}: ${dtype}">${c} <small style="opacity:.6">${isNum?'#':'Aa'}</small></span>`;
  }).join('');
}

/* ════════════════════════════════════════════════
   POPULATE MODEL SECTION
   ════════════════════════════════════════════════ */
function populateModelSection(ml, metrics) {
  $('#m-task').textContent       = ml.task_type || '—';
  $('#m-target').textContent     = ml.target_column || '—';
  $('#m-feat-count').textContent = (ml.features||[]).length;

  // metric chips
  const row = $('#metrics-row');
  row.innerHTML = Object.entries(metrics).map(([k,v]) =>
    `<div class="metric-chip"><span class="metric-chip__key">${k}</span><span class="metric-chip__val">${typeof v === 'number' ? v.toFixed(4) : v}</span></div>`
  ).join('');

  // feature tags
  const ft = $('#feature-tags');
  ft.innerHTML = (ml.features||[]).map(f =>
    `<span class="col-tag">${f}</span>`
  ).join('');
}

/* ════════════════════════════════════════════════
   LOAD CHARTS
   ════════════════════════════════════════════════ */
function setCachedImg(wrapId, src) {
  const wrap = $(`#${wrapId}`);
  if (!wrap) return;
  if (!src) { wrap.innerHTML = `<div class="no-data"><i class="fa-solid fa-ban"></i> Not available</div>`; return; }
  const url = `/static/${src}?t=${Date.now()}`;
  wrap.innerHTML = `<img src="${url}" alt="Chart" loading="lazy">`;
}

function loadCharts(ch) {
  setCachedImg('wrap-heatmap',    ch.correlation_heatmap);
  setCachedImg('wrap-dist',       ch.target_distribution);
  setCachedImg('wrap-fi',         ch.feature_importance);
  setCachedImg('wrap-heatmap-full', ch.correlation_heatmap);
  setCachedImg('wrap-dist-full',  ch.target_distribution);
  setCachedImg('wrap-fi-full',    ch.feature_importance);
}

async function loadChartSection() {
  if (!State.modelTrained) return;
  try {
    const d = await fetchJSON('/api/model');
    const ch = d.charts || {};
    State.charts = ch;
    loadCharts(ch);
  } catch(e) { console.warn(e); }
}

async function regenCharts() {
  toast('Regenerating charts…', 'info');
  try {
    await fetchJSON('/api/retrain', {method:'POST'});
    // Wait a moment then reload
    setTimeout(async () => {
      const d = await fetchJSON('/api/model');
      loadCharts(d.charts || {});
      toast('Charts regenerated ✓', 'success');
    }, 4000);
  } catch(e) { toast('Chart generation failed', 'error'); }
}

$('#refresh-heatmap').addEventListener('click', regenCharts);
$('#refresh-dist').addEventListener('click',    regenCharts);
$('#btn-regen-all')?.addEventListener('click',  regenCharts);

/* ════════════════════════════════════════════════
   PREDICT FORM
   ════════════════════════════════════════════════ */
function buildPredictForm(features) {
  const grid = $('#form-fields');
  if (!features.length) { grid.innerHTML = '<p style="color:var(--txt-muted)">No features available yet.</p>'; return; }
  grid.innerHTML = features.map(f => `
    <div class="form-field">
      <label for="ff-${f}">${f}</label>
      <input id="ff-${f}" name="${f}" type="number" step="any" placeholder="0" data-feature="${f}">
    </div>
  `).join('');
}

$('#btn-sample').addEventListener('click', () => {
  $$('.form-field input[data-feature]').forEach(inp => {
    inp.value = (Math.random() * 100).toFixed(2);
  });
});

$('#btn-clear-form').addEventListener('click', () => {
  $$('.form-field input').forEach(i => i.value = '');
  $('#result-card').classList.add('hidden');
});

$('#predict-form').addEventListener('submit', async e => {
  e.preventDefault();
  const payload = {};
  $$('.form-field input[data-feature]').forEach(i => {
    payload[i.dataset.feature] = parseFloat(i.value) || 0;
  });
  const btn = $('#btn-predict');
  btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Predicting…';
  try {
    const d = await fetchJSON('/api/predict', {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)
    });
    const res = d.result || {};
    const rc = $('#result-card');
    rc.classList.remove('hidden');
    $('#result-value').textContent = res.prediction ?? '—';
    $('#result-target-badge').textContent = res.target_column || 'Target';
    // Probabilities
    const probaWrap = $('#result-proba');
    if (res.probabilities) {
      probaWrap.innerHTML = Object.entries(res.probabilities).map(([cls,p]) =>
        `<span><strong>${cls}</strong>: ${(p*100).toFixed(1)}%</span>`
      ).join(' · ');
    } else { probaWrap.innerHTML = ''; }
    toast('Prediction complete ✓', 'success');
  } catch(e) {
    toast(`Prediction failed: ${e.message}`, 'error');
  } finally {
    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-bolt"></i> Generate Prediction';
  }
});

/* ════════════════════════════════════════════════
   RETRAIN
   ════════════════════════════════════════════════ */
$('#btn-retrain')?.addEventListener('click', async () => {
  try {
    await fetchJSON('/api/retrain', {method:'POST'});
    toast('Retraining started in background…', 'info');
    startPolling();
  } catch(e) { toast('Retrain failed', 'error'); }
});

/* ════════════════════════════════════════════════
   LOGS
   ════════════════════════════════════════════════ */
async function refreshLogs() {
  try {
    const d = await fetchJSON('/api/logs');
    const lines = d.lines || [];
    const q = $('#log-search').value.toLowerCase();
    const filtered = q ? lines.filter(l => l.toLowerCase().includes(q)) : lines;
    const console_ = $('#log-console');
    console_.innerHTML = filtered.map(l => {
      const cls = l.includes('ERROR') ? 'log-line--error'
                : l.includes('WARN')  ? 'log-line--warn'
                : l.includes('INFO')  ? 'log-line--info' : '';
      return `<div class="log-line ${cls}">${l}</div>`;
    }).join('');
    console_.scrollTop = console_.scrollHeight;
  } catch(e) { console.warn('Log fetch error', e); }
}
$('#btn-refresh-logs').addEventListener('click', refreshLogs);
$('#btn-scroll-bottom').addEventListener('click', () => { const c=$('#log-console'); c.scrollTop=c.scrollHeight; });
$('#log-search').addEventListener('input', () => refreshLogs());

/* ════════════════════════════════════════════════
   FILE UPLOAD
   ════════════════════════════════════════════════ */
async function refreshPrevUploads() {
  try {
    const d = await fetchJSON('/api/uploads');
    const files = d.files || [];
    const wrap = $('#prev-uploads');
    if (!files.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = `
      <p style="font-size:.78rem;color:var(--txt-dim);margin-bottom:.5rem;text-transform:uppercase;letter-spacing:.06em;">Previous Uploads</p>
      <div class="uploads-list">
        ${files.map(f => `
          <div class="upload-item">
            <span class="upload-item__name"><i class="fa-solid fa-file-lines" style="color:var(--indigo);margin-right:.5rem;"></i>${f.filename}</span>
            <span>${f.size_kb} KB · ${f.modified}</span>
          </div>
        `).join('')}
      </div>`;
  } catch(e) { /* ignore */ }
}

function setupDropZone() {
  const dz   = $('#drop-zone');
  const inp  = $('#file-input');
  const prog = $('#upload-progress');
  const fill = $('#progress-fill');
  const pct_ = $('#progress-pct');
  const inner= $('#drop-inner');

  ['dragenter','dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag-over'); }));
  ['dragleave','drop'].forEach(ev => dz.addEventListener(ev, ()=> dz.classList.remove('drag-over')));
  dz.addEventListener('drop', e => { e.preventDefault(); const f=e.dataTransfer.files[0]; if(f) uploadFile(f); });
  inp.addEventListener('change', () => { if(inp.files[0]) uploadFile(inp.files[0]); });

  async function uploadFile(file) {
    inner.classList.add('hidden');
    prog.classList.remove('hidden');

    const fd = new FormData();
    fd.append('file', file);

    // XHR for progress
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.upload.addEventListener('progress', e => {
      if (e.lengthComputable) {
        const p = Math.round(e.loaded / e.total * 100);
        fill.style.width = p + '%';
        pct_.textContent = p + ' %';
      }
    });
    xhr.onload = () => {
      inner.classList.remove('hidden');
      prog.classList.add('hidden');
      fill.style.width = '0%';
      inp.value = '';
      if (xhr.status === 200) {
        const res = JSON.parse(xhr.responseText);
        toast(`✓ Uploaded "${res.filename}" — ${fmt(res.rows)} rows detected. Retraining…`, 'success', 6000);
        State.modelTrained = false;
        startPolling();
        refreshPrevUploads();
      } else {
        let msg = 'Upload failed';
        try { msg = JSON.parse(xhr.responseText).message || msg; } catch(_) {}
        toast(msg, 'error');
      }
    };
    xhr.onerror = () => { inner.classList.remove('hidden'); prog.classList.add('hidden'); toast('Network error during upload', 'error'); };
    xhr.send(fd);
  }
}
setupDropZone();

/* ════════════════════════════════════════════════
   INIT
   ════════════════════════════════════════════════ */
async function init() {
  // Hide splash after brief delay so DOM is ready
  setTimeout(() => { $('#splash').classList.add('fade-out'); }, 1200);
  startPolling();
  refreshPrevUploads();
}
window.addEventListener('DOMContentLoaded', init);
