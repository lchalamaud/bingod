import express from 'express';
import { createServer } from 'node:http';
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const GRID_SIZE = Math.min(10, Math.max(2, parseInt(process.env.BINGO_GRID_SIZE ?? '5', 10) || 5));
const SHINY_RATE = Math.min(1, Math.max(0, Number(process.env.BINGO_SHINY_RATE ?? '0.05') || 0));
const CELL_COUNT = GRID_SIZE * GRID_SIZE;
// Mot de passe de la page /reset (remise à zéro de toute la partie) ; vide = remise à zéro désactivée
const RESET_PASSWORD = process.env.BINGO_RESET_PASSWORD ?? '';
// Grille impaire : la case centrale est libre (sans citation, toujours cochée)
const FREE_INDEX = GRID_SIZE % 2 === 1 ? Math.floor(CELL_COUNT / 2) : null;
const QUOTE_COUNT = FREE_INDEX === null ? CELL_COUNT : CELL_COUNT - 1;
const freeMarks = () => new Set(FREE_INDEX === null ? [] : [FREE_INDEX]);

const { quotes } = JSON.parse(readFileSync(path.join(__dirname, 'quotes.json'), 'utf8'));
// Types libres, dans l'ordre de première apparition (le front en tire la couleur et la légende)
const TYPES = [...new Set(quotes.map((q) => String(q.type ?? '').trim()).filter(Boolean))];
const regularPool = quotes.filter((q) => !q.shiny);
const shinyPool = quotes.filter((q) => q.shiny);
if (regularPool.length < QUOTE_COUNT) {
  console.error(`Il faut au moins ${QUOTE_COUNT} citations non shiny dans quotes.json (trouvé : ${regularPool.length}).`);
  process.exit(1);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const shuffle = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

function generateGrid() {
  const regular = shuffle(regularPool);
  const shiny = shuffle(shinyPool);
  const cells = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    if (i === FREE_INDEX) {
      cells.push({ text: '', type: null, shiny: false, free: true });
      continue;
    }
    const useShiny = shiny.length > 0 && Math.random() < SHINY_RATE;
    const quote = useShiny ? shiny.pop() : regular.pop();
    cells.push({ text: quote.text, type: String(quote.type ?? '').trim(), shiny: Boolean(quote.shiny) });
  }
  return cells;
}

function hasBingo(marked) {
  const n = GRID_SIZE;
  const on = (r, c) => marked.has(r * n + c);
  const lines = [];
  for (let i = 0; i < n; i++) {
    lines.push(Array.from({ length: n }, (_, k) => i * n + k));
    lines.push(Array.from({ length: n }, (_, k) => k * n + i));
  }
  lines.push(Array.from({ length: n }, (_, k) => k * n + k));
  lines.push(Array.from({ length: n }, (_, k) => k * n + (n - 1 - k)));
  return lines.find((line) => line.every((idx) => on(Math.floor(idx / n), idx % n))) ?? null;
}

/** @type {Map<string, {id:string,name:string,cells:object[],marked:Set<number>,bingoLine:number[]|null,joinedAt:number}>} */
const players = new Map();

const publicPlayer = (p) => ({ id: p.id, name: p.name, marked: p.marked.size, bingo: p.bingoLine !== null });
const privateState = (p) => ({
  id: p.id,
  name: p.name,
  cells: p.cells,
  marked: [...p.marked],
  bingoLine: p.bingoLine,
});

const app = express();
app.use(express.json());

app.get('/api/config', (_req, res) => res.json({ gridSize: GRID_SIZE, types: TYPES }));

app.post('/api/join', (req, res) => {
  const name = String(req.body?.name ?? '').trim().slice(0, 24);
  if (!name) return res.status(400).json({ error: 'Le prénom est obligatoire.' });
  const player = { id: randomUUID(), name, cells: generateGrid(), marked: freeMarks(), bingoLine: null, joinedAt: Date.now() };
  players.set(player.id, player);
  broadcast();
  res.json(privateState(player));
});

app.get('/api/players/:id', (req, res) => {
  const player = players.get(req.params.id);
  if (!player) return res.status(404).json({ error: 'Joueur inconnu.' });
  res.json(privateState(player));
});

app.post('/api/players/:id/toggle', (req, res) => {
  const player = players.get(req.params.id);
  if (!player) return res.status(404).json({ error: 'Joueur inconnu.' });
  const index = Number(req.body?.index);
  if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT) return res.status(400).json({ error: 'Case invalide.' });
  if (index === FREE_INDEX) return res.status(400).json({ error: 'La case libre reste cochée.' });
  if (player.marked.has(index)) player.marked.delete(index);
  else player.marked.add(index);
  player.bingoLine = hasBingo(player.marked);
  broadcast();
  res.json(privateState(player));
});

app.post('/api/players/:id/reset', (req, res) => {
  const player = players.get(req.params.id);
  if (!player) return res.status(404).json({ error: 'Joueur inconnu.' });
  player.marked = freeMarks();
  player.bingoLine = null;
  broadcast();
  res.json(privateState(player));
});

app.delete('/api/players/:id', (req, res) => {
  if (!players.delete(req.params.id)) return res.status(404).json({ error: 'Joueur inconnu.' });
  broadcast();
  res.status(204).end();
});

// Comparaison à durée constante (les empreintes ont toujours la même longueur)
const digest = (value) => createHash('sha256').update(String(value)).digest();
const checkPassword = (value) => timingSafeEqual(digest(value), digest(RESET_PASSWORD));

// Remise à zéro de toute la partie : supprime tous les joueurs et renvoie chacun au formulaire
app.post('/api/reset', async (req, res) => {
  if (!RESET_PASSWORD) return res.status(403).json({ error: 'Remise à zéro désactivée : BINGO_RESET_PASSWORD est vide.' });
  if (!checkPassword(req.body?.password ?? '')) {
    await wait(800); // freine les essais en série
    return res.status(401).json({ error: 'Mot de passe incorrect.' });
  }
  const removed = players.size;
  players.clear();
  broadcast(JSON.stringify({ type: 'reset' }));
  broadcast();
  console.log(`Partie remise à zéro (${removed} grille(s) supprimée(s)).`);
  res.json({ removed });
});

const dist = path.join(__dirname, '..', 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function snapshot() {
  const list = [...players.values()].sort((a, b) => a.joinedAt - b.joinedAt).map(publicPlayer);
  return JSON.stringify({ type: 'participants', participants: list });
}
function broadcast(message = snapshot()) {
  for (const client of wss.clients) if (client.readyState === 1) client.send(message);
}
wss.on('connection', (socket) => socket.send(snapshot()));

server.listen(PORT, () => console.log(`Bingo ${GRID_SIZE}x${GRID_SIZE} sur http://localhost:${PORT}`));
