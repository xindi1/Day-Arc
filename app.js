const STORAGE_KEY = 'day-arc-v1';
const THEME_KEY = 'day-arc-theme';
const PIXELS_PER_LANE = 56;
const LANE_ORDER = ['Focus', 'Admin', 'Health', 'Home', 'Personal'];
const ring = document.getElementById('ringProgress');
const countdownEl = document.getElementById('countdown');
const percentEl = document.getElementById('percentComplete');
const currentTimeEl = document.getElementById('currentTime');
const currentDateEl = document.getElementById('currentDate');
const taskCountEl = document.getElementById('taskCount');
const timelineGrid = document.getElementById('timelineGrid');
const nowLine = document.getElementById('nowLine');
const taskList = document.getElementById('taskList');
const emptyState = document.getElementById('emptyState');
const taskForm = document.getElementById('taskForm');
const resetDayBtn = document.getElementById('resetDayBtn');
const themeToggle = document.getElementById('themeToggle');

const ringRadius = 46;
const circumference = 2 * Math.PI * ringRadius;
ring.style.strokeDasharray = `${circumference}`;

let state = loadState();
applyTheme(loadTheme());
render();
updateClock();
setInterval(updateClock, 1000);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js');
  });
}

taskForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const formData = new FormData(taskForm);
  const title = String(formData.get('taskTitle') || '').trim();
  const start = String(formData.get('taskStart') || '');
  const end = String(formData.get('taskEnd') || '');
  const lane = String(formData.get('taskLane') || 'Focus');
  const priority = String(formData.get('taskPriority') || 'Medium');
  const notes = String(formData.get('taskNotes') || '').trim();

  if (!title || !start || !end) return;

  const startMin = timeToMinutes(start);
  const endMin = timeToMinutes(end);

  if (endMin <= startMin) {
    alert('End time must be later than start time within the same day.');
    return;
  }

  const task = {
    id: crypto.randomUUID(),
    title,
    start,
    end,
    lane,
    priority,
    notes,
    startMin,
    endMin,
  };

  state.tasks.push(task);
  state.tasks.sort((a, b) => a.startMin - b.startMin);
  saveState();
  taskForm.reset();
  render();
});

resetDayBtn.addEventListener('click', () => {
  if (!state.tasks.length) return;
  if (confirm('Clear all tasks for today?')) {
    state.tasks = [];
    saveState();
    render();
  }
});

themeToggle.addEventListener('click', () => {
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  applyTheme(next);
  localStorage.setItem(THEME_KEY, next);
});

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { tasks: [], dayStamp: todayStamp() };
    const parsed = JSON.parse(raw);
    if (parsed.dayStamp !== todayStamp()) {
      return { tasks: [], dayStamp: todayStamp() };
    }
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      dayStamp: parsed.dayStamp || todayStamp(),
    };
  } catch {
    return { tasks: [], dayStamp: todayStamp() };
  }
}

function saveState() {
  state.dayStamp = todayStamp();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadTheme() {
  return localStorage.getItem(THEME_KEY) || 'dark';
}

function applyTheme(theme) {
  document.body.classList.toggle('light', theme === 'light');
  themeToggle.textContent = theme === 'light' ? 'Dark mode' : 'Light mode';
}

function updateClock() {
  if (state.dayStamp !== todayStamp()) {
    state = { tasks: [], dayStamp: todayStamp() };
    saveState();
    render();
  }

  const now = new Date();
  const endOfDay = new Date(now);
  endOfDay.setHours(24, 0, 0, 0);
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const remainingMs = endOfDay - now;
  const elapsedMs = now - startOfDay;
  const totalMs = 24 * 60 * 60 * 1000;
  const elapsedPct = Math.min(elapsedMs / totalMs, 1);

  countdownEl.textContent = formatDuration(remainingMs);
  percentEl.textContent = `${Math.round(elapsedPct * 100)}% elapsed`;
  currentTimeEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  currentDateEl.textContent = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

  ring.style.strokeDashoffset = String(circumference * elapsedPct);

  const currentMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  nowLine.style.left = `${(currentMinutes / 1440) * 100}%`;
}

function render() {
  renderTimeline();
  renderTaskList();
  taskCountEl.textContent = `${state.tasks.length} scheduled`;
}

function renderTimeline() {
  timelineGrid.innerHTML = '';
  const lanesUsed = [...new Set(state.tasks.map(task => task.lane))];
  const laneOrder = LANE_ORDER.filter(lane => lanesUsed.includes(lane));
  const activeLanes = laneOrder.length ? laneOrder : ['Focus'];
  timelineGrid.style.height = `${activeLanes.length * PIXELS_PER_LANE + 24}px`;

  activeLanes.forEach((lane, laneIndex) => {
    const label = document.createElement('div');
    label.textContent = lane;
    label.style.position = 'absolute';
    label.style.left = '8px';
    label.style.top = `${laneIndex * PIXELS_PER_LANE + 6}px`;
    label.style.fontSize = '0.72rem';
    label.style.color = 'var(--muted)';
    timelineGrid.appendChild(label);
  });

  state.tasks.forEach(task => {
    const laneIndex = activeLanes.indexOf(task.lane);
    const block = document.createElement('article');
    block.className = 'task-block';
    block.dataset.lane = task.lane;

    const leftPct = (task.startMin / 1440) * 100;
    const widthPct = ((task.endMin - task.startMin) / 1440) * 100;

    block.style.left = `${leftPct}%`;
    block.style.width = `max(${widthPct}%, 46px)`;
    block.style.top = `${laneIndex * PIXELS_PER_LANE + 22}px`;
    block.style.height = '36px';

    block.innerHTML = `
      <h3>${escapeHtml(task.title)}</h3>
      <p>${task.start}–${task.end}</p>
    `;
    block.title = `${task.title}\n${task.start}–${task.end}${task.notes ? `\n${task.notes}` : ''}`;
    timelineGrid.appendChild(block);
  });
}

function renderTaskList() {
  taskList.innerHTML = '';
  emptyState.classList.toggle('hidden', state.tasks.length > 0);

  state.tasks.forEach(task => {
    const card = document.createElement('article');
    card.className = 'task-item';
    card.innerHTML = `
      <div>
        <h3>${escapeHtml(task.title)}</h3>
        <div class="task-meta">${task.start}–${task.end}${task.notes ? ` · ${escapeHtml(task.notes)}` : ''}</div>
        <div class="task-badges">
          <span class="badge">${task.lane}</span>
          <span class="badge">${task.priority}</span>
          <span class="badge">${formatMinutes(task.endMin - task.startMin)}</span>
        </div>
      </div>
      <button class="icon-btn" type="button" aria-label="Delete task">Delete</button>
    `;

    card.querySelector('button').addEventListener('click', () => {
      state.tasks = state.tasks.filter(item => item.id !== task.id);
      saveState();
      render();
    });

    taskList.appendChild(card);
  });
}

function timeToMinutes(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function formatMinutes(total) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours && minutes) return `${hours}h ${minutes}m`;
  if (hours) return `${hours}h`;
  return `${minutes}m`;
}

function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function todayStamp() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
