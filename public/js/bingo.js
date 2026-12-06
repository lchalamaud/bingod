const LIST_URL = 'data/citations.csv';
const STORAGE_KEY = 'bingo-citations-v2';

// Couleurs par type : teinte (0-360) imposée ici si besoin, sinon calculée automatiquement à partir du nom du type.
// (Un type absent de cette liste reçoit une teinte automatique.)
const TYPE_HUES = { 'citation': 215, 'événement': 20, 'action': 140 };

// ---------- CSV ----------
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const TRUE_VALUES = ['1', 'oui', 'o', 'yes', 'y', 'true', 'vrai', 'x', 'shiny', 'rare'];

function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delim = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
  const rows = []; let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i+1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i+1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }

  let col = { text: 0, type: 1, rare: 2 };
  if (rows.length && ['citation', 'citations', 'texte', 'quote'].includes(norm(rows[0][0]))) {
    const header = rows.shift();
    header.forEach((h, i) => {
      const n = norm(h);
      if (['citation', 'citations', 'texte', 'quote'].includes(n)) col.text = i;
      else if (n === 'type') col.type = i;
      else if (['rare', 'rarete', 'shiny'].includes(n)) col.rare = i;
    });
  }
  return rows
    .map(r => ({
      text: (r[col.text] || '').trim(),
      type: (r[col.type] || '').trim(),
      shiny: TRUE_VALUES.includes(norm(r[col.rare])),
    }))
    .filter(r => r.text);
}

// ---------- Couleurs ----------
function hueFor(type) {
  if (!type) return null;
  const key = norm(type);
  for (const k in TYPE_HUES) if (norm(k) === key) return TYPE_HUES[k];
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h * 137) % 360;
}

// ---------- Grille ----------
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newGrid(items) {
  // Plus grande taille possible parmi 5, 4, 3 (case "libre" au centre si taille impaire)
  const size = [5, 4, 3].find(s => items.length >= s * s - (s % 2)) || 0;
  if (!size) return null;
  const free = size % 2 === 1;
  const picks = shuffle(items).slice(0, size * size - (free ? 1 : 0));
  const cells = picks.map(p => ({ ...p, checked: false }));
  if (free) cells.splice((size * size - 1) / 2, 0, { free: true, text: 'LIBRE', checked: true });
  return { size, cells };
}

function loadState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

function winningIndexes() {
  const n = state.size, c = state.cells, win = new Set();
  const lines = [];
  for (let i = 0; i < n; i++) {
    lines.push([...Array(n)].map((_, j) => i * n + j));
    lines.push([...Array(n)].map((_, j) => j * n + i));
  }
  lines.push([...Array(n)].map((_, i) => i * n + i));
  lines.push([...Array(n)].map((_, i) => i * n + (n - 1 - i)));
  lines.forEach(l => { if (l.every(i => c[i].checked)) l.forEach(i => win.add(i)); });
  return win;
}

// ---------- Rendu ----------
let state = null;
const gridEl = document.getElementById('grid');
const bannerEl = document.getElementById('banner');
const legendEl = document.getElementById('legend');

function colorize(el, type) {
  const h = hueFor(type);
  if (h !== null) { el.style.setProperty('--h', h); el.style.setProperty('--s', '70%'); }
}

function renderLegend() {
  legendEl.innerHTML = '';
  const types = [...new Set(state.cells.map(c => c.type).filter(Boolean))];
  types.forEach(t => {
    const s = document.createElement('span'), i = document.createElement('i');
    colorize(i, t); // pastille
    s.append(i, t); legendEl.appendChild(s);
  });
  if (state.cells.some(c => c.shiny)) {
    const s = document.createElement('span'); s.textContent = '✨ rare'; legendEl.appendChild(s);
  }
}

function render() {
  const win = winningIndexes();
  gridEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
  gridEl.innerHTML = '';
  state.cells.forEach((cell, i) => {
    const b = document.createElement('button');
    b.className = 'cell' + (cell.checked ? ' checked' : '') + (cell.free ? ' free' : '')
                + (cell.shiny ? ' shiny' : '') + (win.has(i) ? ' win' : '');
    colorize(b, cell.type);
    if (cell.type) b.title = cell.type;
    const s = document.createElement('span'); s.textContent = cell.text; b.appendChild(s);
    if (!cell.free) b.onclick = () => { cell.checked = !cell.checked; saveState(); render(); };
    gridEl.appendChild(b);
  });
  bannerEl.style.display = win.size ? 'block' : 'none';
  renderLegend();
}

async function fetchItems() {
  const res = await fetch(LIST_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(LIST_URL + ' introuvable (' + res.status + ')');
  return parseCSV(await res.text());
}

function applyItems(items) {
  const grid = newGrid(items);
  if (!grid) throw new Error('Pas assez de lignes dans ' + LIST_URL + ' (8 minimum).');
  state = grid; saveState(); render();
}

async function start(forceNew) {
  document.getElementById('error').textContent = '';
  if (!forceNew) {
    const saved = loadState();
    if (saved && saved.cells && saved.size) { state = saved; return render(); }
  }
  try {
    applyItems(await fetchItems());
  } catch (e) {
    gridEl.innerHTML = ''; legendEl.innerHTML = ''; bannerEl.style.display = 'none';
    const err = document.getElementById('error');
    err.textContent = 'Erreur : ' + e.message;
    if (e instanceof TypeError) { // typiquement file:// bloqué par le navigateur
      err.append(document.createElement('br'), 'Lecture automatique impossible (ouverture en local ?). Sélectionnez le fichier : ');
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,text/csv,text/plain';
      inp.onchange = async () => {
        try { applyItems(parseCSV(await inp.files[0].text())); err.textContent = ''; }
        catch (e2) { err.textContent = 'Erreur : ' + e2.message; }
      };
      err.appendChild(inp);
    }
  }
}

document.getElementById('reset').onclick = () => {
  if (confirm('Tirer une nouvelle grille ? Votre progression actuelle sera perdue.')) start(true);
};
start(false);
