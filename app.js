/* ── Utilities ──────────────────────────────────────── */
const $ = id => document.getElementById(id);
const qs = sel => document.querySelector(sel);
const qsa = sel => [...document.querySelectorAll(sel)];

function save(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
function load(key, def) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; }
  catch { return def; }
}

/* ══ CLOCK & GREETING ═══════════════════════════════════ */
function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  $('clock').textContent = `${hh}:${mm}:${ss}`;

  const h = now.getHours();
  $('greeting').textContent =
    h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';

  $('current-date').textContent = now.toLocaleDateString(undefined, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });
}
updateClock();
setInterval(updateClock, 1000);

/* ══ DARK MODE ═══════════════════════════════════════════ */
const themeBtn = $('theme-toggle');
let darkMode = load('theme', false);

function applyTheme() {
  document.documentElement.dataset.theme = darkMode ? 'dark' : '';
  themeBtn.textContent = darkMode ? '☀️' : '🌙';
}
applyTheme();

themeBtn.addEventListener('click', () => {
  darkMode = !darkMode;
  save('theme', darkMode);
  applyTheme();
});

/* ══ WEATHER ════════════════════════════════════════════ */
const WMO_CODES = {
  0: ['Clear sky', '☀️'],
  1: ['Mainly clear', '🌤️'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁️'],
  45: ['Foggy', '🌫️'], 48: ['Foggy', '🌫️'],
  51: ['Light drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Heavy drizzle', '🌧️'],
  61: ['Light rain', '🌧️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'],
  71: ['Light snow', '🌨️'], 73: ['Snow', '❄️'], 75: ['Heavy snow', '❄️'],
  80: ['Rain showers', '🌦️'], 81: ['Rain showers', '🌧️'], 82: ['Violent showers', '⛈️'],
  95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm + hail', '⛈️'], 99: ['Thunderstorm + hail', '⛈️'],
};

async function loadWeather() {
  const container = $('weather-content');
  if (!navigator.geolocation) {
    container.innerHTML = '<div class="weather-loading">Geolocation not supported.</div>';
    return;
  }
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    const { latitude: lat, longitude: lon } = coords;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
        + `&current_weather=true&hourly=relativehumidity_2m,windspeed_10m`
        + `&forecast_days=1&timezone=auto`;
      const res = await fetch(url);
      const data = await res.json();
      const cw = data.current_weather;
      const [desc, icon] = WMO_CODES[cw.weathercode] ?? ['Unknown', '🌡️'];

      // current hour index for humidity
      const hour = new Date().getHours();
      const humidity = data.hourly?.relativehumidity_2m?.[hour] ?? '–';

      // reverse geocode (nominatim)
      let locationName = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
      try {
        const geo = await fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
          { headers: { 'Accept-Language': 'en' } }
        );
        const gd = await geo.json();
        locationName = gd.address?.city || gd.address?.town || gd.address?.village || locationName;
      } catch {}

      container.innerHTML = `
        <div class="weather-main">
          <span class="weather-icon">${icon}</span>
          <div>
            <div class="weather-temp">${Math.round(cw.temperature)}°C</div>
            <div class="weather-desc">${desc}</div>
          </div>
        </div>
        <div class="weather-meta">
          <span>💨 ${cw.windspeed} km/h</span>
          <span>💧 ${humidity}%</span>
        </div>
        <div class="weather-location">📍 ${locationName}</div>`;
    } catch {
      container.innerHTML = '<div class="weather-loading">Could not load weather.</div>';
    }
  }, () => {
    container.innerHTML = '<div class="weather-loading">Location access denied.</div>';
  });
}
loadWeather();

/* ══ POMODORO ═══════════════════════════════════════════ */
let pomoInterval = null;
let pomoSecondsLeft = 25 * 60;
let pomoRunning = false;
let pomoSessions = load('pomoSessions', 0);
let pomoDate = load('pomoDate', '');

// reset session count daily
const today = new Date().toDateString();
if (pomoDate !== today) { pomoSessions = 0; save('pomoSessions', 0); save('pomoDate', today); }
$('pomo-sessions').textContent = pomoSessions;

function formatTime(s) {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
$('pomo-time').textContent = formatTime(pomoSecondsLeft);

qsa('.pomo-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    if (pomoRunning) return;
    qsa('.pomo-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    pomoSecondsLeft = Number(tab.dataset.minutes) * 60;
    $('pomo-time').textContent = formatTime(pomoSecondsLeft);
  });
});

$('pomo-start').addEventListener('click', () => {
  if (pomoRunning) {
    clearInterval(pomoInterval);
    pomoRunning = false;
    $('pomo-start').textContent = 'Start';
  } else {
    pomoRunning = true;
    $('pomo-start').textContent = 'Pause';
    pomoInterval = setInterval(() => {
      pomoSecondsLeft--;
      $('pomo-time').textContent = formatTime(pomoSecondsLeft);
      if (pomoSecondsLeft <= 0) {
        clearInterval(pomoInterval);
        pomoRunning = false;
        $('pomo-start').textContent = 'Start';
        const activeTab = qs('.pomo-tab.active');
        if (activeTab?.dataset.minutes === '25') {
          pomoSessions++;
          save('pomoSessions', pomoSessions);
          $('pomo-sessions').textContent = pomoSessions;
        }
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('Pomodoro', { body: 'Time is up!' });
        }
        alert('Time is up!');
      }
    }, 1000);
  }
});

$('pomo-reset').addEventListener('click', () => {
  clearInterval(pomoInterval);
  pomoRunning = false;
  $('pomo-start').textContent = 'Start';
  const activeTab = qs('.pomo-tab.active');
  pomoSecondsLeft = Number(activeTab.dataset.minutes) * 60;
  $('pomo-time').textContent = formatTime(pomoSecondsLeft);
});

/* ══ TASKS ══════════════════════════════════════════════ */
let tasks = load('tasks', []);
let taskFilter = 'all';

function saveTasks() { save('tasks', tasks); }

function renderTasks() {
  const list = $('task-list');
  const filtered = tasks.filter(t =>
    taskFilter === 'all' ? true : taskFilter === 'active' ? !t.done : t.done
  );
  list.innerHTML = filtered.map(t => `
    <li class="task-item ${t.done ? 'done' : ''}" data-id="${t.id}">
      <input class="task-check" type="checkbox" ${t.done ? 'checked' : ''} />
      <span class="task-text">${escHtml(t.text)}</span>
      <button class="task-del" title="Delete">✕</button>
    </li>`).join('');

  // wire up events
  list.querySelectorAll('.task-check').forEach((cb, i) => {
    cb.addEventListener('change', () => {
      const id = cb.closest('.task-item').dataset.id;
      const t = tasks.find(x => x.id === id);
      if (t) { t.done = cb.checked; saveTasks(); renderTasks(); }
    });
  });
  list.querySelectorAll('.task-del').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.closest('.task-item').dataset.id;
      tasks = tasks.filter(t => t.id !== id);
      saveTasks(); renderTasks();
    });
  });

  const remaining = tasks.filter(t => !t.done).length;
  $('task-count').textContent = `${remaining} remaining`;
}

function addTask() {
  const input = $('task-input');
  const text = input.value.trim();
  if (!text) return;
  tasks.push({ id: crypto.randomUUID(), text, done: false });
  input.value = '';
  saveTasks(); renderTasks();
}

$('task-add').addEventListener('click', addTask);
$('task-input').addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

$('clear-done').addEventListener('click', () => {
  tasks = tasks.filter(t => !t.done);
  saveTasks(); renderTasks();
});

qsa('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    qsa('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    taskFilter = btn.dataset.filter;
    renderTasks();
  });
});

renderTasks();

/* ══ NOTES ══════════════════════════════════════════════ */
let notes = load('notes', [{ id: crypto.randomUUID(), title: 'Note 1', body: '' }]);
let activeNoteId = load('activeNoteId', notes[0]?.id);
let saveTimeout = null;

function saveNotes() { save('notes', notes); }

function renderNoteSelect() {
  const sel = $('note-select');
  sel.innerHTML = notes.map(n =>
    `<option value="${n.id}" ${n.id === activeNoteId ? 'selected' : ''}>${escHtml(n.title)}</option>`
  ).join('');
}

function loadActiveNote() {
  const note = notes.find(n => n.id === activeNoteId);
  $('note-editor').value = note?.body ?? '';
}

function renderNotes() { renderNoteSelect(); loadActiveNote(); }

$('note-new').addEventListener('click', () => {
  const n = { id: crypto.randomUUID(), title: `Note ${notes.length + 1}`, body: '' };
  notes.push(n);
  activeNoteId = n.id;
  save('activeNoteId', activeNoteId);
  saveNotes();
  renderNotes();
});

$('note-delete').addEventListener('click', () => {
  if (notes.length === 1) { notes[0].body = ''; notes[0].title = 'Note 1'; saveNotes(); renderNotes(); return; }
  notes = notes.filter(n => n.id !== activeNoteId);
  activeNoteId = notes[0]?.id;
  save('activeNoteId', activeNoteId);
  saveNotes();
  renderNotes();
});

$('note-select').addEventListener('change', e => {
  activeNoteId = e.target.value;
  save('activeNoteId', activeNoteId);
  loadActiveNote();
});

$('note-editor').addEventListener('input', e => {
  const note = notes.find(n => n.id === activeNoteId);
  if (!note) return;
  note.body = e.target.value;

  // update title from first line
  const firstLine = note.body.split('\n')[0].trim().slice(0, 30);
  if (firstLine) note.title = firstLine;

  $('note-saved').textContent = 'Saving…';
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    saveNotes();
    renderNoteSelect();
    $('note-saved').textContent = 'Saved ✓';
  }, 600);
});

renderNotes();

/* ══ QUICK LINKS ════════════════════════════════════════ */
let links = load('links', [
  { id: crypto.randomUUID(), name: 'GitHub', url: 'https://github.com' },
  { id: crypto.randomUUID(), name: 'Google', url: 'https://google.com' },
]);

function saveLinks() { save('links', links); }

function getFavicon(url) {
  try { return `https://www.google.com/s2/favicons?sz=64&domain=${new URL(url).hostname}`; }
  catch { return ''; }
}

function renderLinks() {
  const grid = $('links-grid');
  grid.innerHTML = links.map(l => `
    <div style="position:relative">
      <a class="link-chip" href="${escAttr(l.url)}" target="_blank" rel="noopener">
        <img class="link-favicon" src="${getFavicon(l.url)}" alt="" onerror="this.style.display='none'" />
        ${escHtml(l.name)}
      </a>
      <button class="link-del-btn" data-id="${l.id}" title="Remove">✕</button>
    </div>`).join('');

  grid.querySelectorAll('.link-del-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      links = links.filter(l => l.id !== btn.dataset.id);
      saveLinks(); renderLinks();
    });
  });
}

$('link-add').addEventListener('click', () => {
  const name = $('link-name').value.trim();
  let url = $('link-url').value.trim();
  if (!name || !url) return;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  links.push({ id: crypto.randomUUID(), name, url });
  $('link-name').value = '';
  $('link-url').value = '';
  saveLinks(); renderLinks();
});

$('link-url').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('link-add').click();
});

renderLinks();

/* ══ XSS helpers ════════════════════════════════════════ */
function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function escAttr(s) { return escHtml(s); }
