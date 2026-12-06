import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const TYPE_LABELS = { classique: 'Classique', defi: 'Défi', culte: 'Culte' };
const MIN_SKELETON_MS = 700;

const storage = {
  get(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* stockage indisponible */ }
  },
  remove(key) {
    try { window.localStorage.removeItem(key); } catch { /* stockage indisponible */ }
  },
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Une erreur est survenue.'), { status: res.status });
  return data;
}

function useParticipants() {
  const [participants, setParticipants] = useState([]);
  useEffect(() => {
    let socket;
    let retry;
    let closed = false;
    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${proto}://${window.location.host}/ws`);
      socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'participants') setParticipants(msg.participants);
      };
      socket.onclose = () => {
        if (!closed) retry = setTimeout(connect, 1500);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, []);
  return participants;
}

function NameForm({ onSubmit, busy, error }) {
  const [name, setName] = useState('');
  return (
    <main className="welcome">
      <h1 className="welcome-title">Bingo<span className="dot">.</span></h1>
      <p className="welcome-sub">Une grille, des citations, un peu de brillance.</p>
      <form
        className="card welcome-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSubmit(name.trim());
        }}
      >
        <label htmlFor="name" className="label">Ton prénom</label>
        <input
          id="name"
          className="input"
          value={name}
          maxLength={24}
          autoFocus
          autoComplete="given-name"
          onChange={(e) => setName(e.target.value)}
          placeholder="Louis"
        />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" type="submit" disabled={busy || !name.trim()}>Rejoindre la partie</button>
      </form>
    </main>
  );
}

function SkeletonGrid({ size }) {
  return (
    <div className="grid" style={{ '--n': size }} aria-busy="true" aria-label="Génération de ta grille">
      {Array.from({ length: size * size }, (_, i) => <div key={i} className="cell skeleton" />)}
    </div>
  );
}

function Cell({ cell, index, marked, winning, onToggle }) {
  const ref = useRef(null);
  const onMove = (e) => {
    if (!cell.shiny || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty('--mx', `${((e.clientX - rect.left) / rect.width) * 100}%`);
    ref.current.style.setProperty('--my', `${((e.clientY - rect.top) / rect.height) * 100}%`);
  };
  const classes = ['cell', `type-${cell.type}`, cell.shiny && 'shiny', marked && 'marked', winning && 'winning'].filter(Boolean).join(' ');
  return (
    <button
      ref={ref}
      type="button"
      role="gridcell"
      className={classes}
      aria-pressed={marked}
      onClick={() => onToggle(index)}
      onPointerMove={onMove}
    >
      <span className="corner" aria-hidden="true" />
      <span className="cell-type">{TYPE_LABELS[cell.type]}{cell.shiny ? ' · Rare' : ''}</span>
      <span className="cell-text">{cell.text}</span>
      {marked && <span className="check" aria-hidden="true">✓</span>}
    </button>
  );
}

function Participants({ participants, selfId, total }) {
  return (
    <aside className="card participants" aria-label="Participants">
      <h2>Participants <span className="count">{participants.length}</span></h2>
      <ul>
        {participants.map((p) => (
          <li key={p.id} className={p.id === selfId ? 'self' : undefined}>
            <span className={`avatar tint-${(p.name.charCodeAt(0) || 0) % 3}`} aria-hidden="true">{p.name[0]?.toUpperCase()}</span>
            <span className="p-name">{p.name}</span>
            {p.bingo
              ? <span className="p-bingo">Bingo</span>
              : <span className="p-progress">{p.marked}/{total}</span>}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function BingoOverlay({ onClose }) {
  const pieces = useMemo(
    () => Array.from({ length: 70 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.2,
      duration: 2.4 + Math.random() * 2,
      drift: (Math.random() - 0.5) * 40,
      color: ['ember', 'classic', 'defi', 'culte', 'shiny-a', 'shiny-b', 'shiny-c'][i % 7],
    })),
    [],
  );
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Bingo !" onClick={onClose}>
      {pieces.map((p, i) => (
        <span
          key={i}
          className={`confetti c-${p.color}`}
          style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s`, '--drift': `${p.drift}vw` }}
        />
      ))}
      <div className="overlay-content">
        <h2 className="overlay-word" aria-hidden="true">
          {'BINGO'.split('').map((l, i) => <span key={i} style={{ animationDelay: `${i * 90}ms` }}>{l}</span>)}
          <span className="overlay-bang" style={{ animationDelay: '520ms' }}>!</span>
        </h2>
        <p className="overlay-sub">Une ligne complète. Bravo !</p>
        <button className="button" type="button" onClick={onClose} autoFocus>Continuer</button>
      </div>
    </div>
  );
}

export default function App() {
  const [gridSize, setGridSize] = useState(5);
  const [player, setPlayer] = useState(null);
  const [phase, setPhase] = useState('boot'); // boot | name | loading | playing
  const [error, setError] = useState('');
  const [showBingo, setShowBingo] = useState(false);
  const participants = useParticipants();
  const hadBingo = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const config = await api('/api/config');
        setGridSize(config.gridSize);
        const savedId = storage.get('bingo-player');
        if (savedId) {
          try {
            const restored = await api(`/api/players/${savedId}`);
            hadBingo.current = restored.bingoLine !== null;
            setPlayer(restored);
            setPhase('playing');
            return;
          } catch {
            storage.remove('bingo-player');
          }
        }
        setPhase('name');
      } catch (e) {
        setError(e.message);
        setPhase('name');
      }
    })();
  }, []);

  const join = useCallback(async (name) => {
    setError('');
    setPhase('loading');
    try {
      const [joined] = await Promise.all([
        api('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }),
        wait(MIN_SKELETON_MS),
      ]);
      storage.set('bingo-player', joined.id);
      hadBingo.current = false;
      setPlayer(joined);
      setPhase('playing');
    } catch (e) {
      setError(e.message);
      setPhase('name');
    }
  }, []);

  // Grille supprimée (autre onglet, serveur redémarré) : retour au formulaire
  const backToForm = useCallback(() => {
    storage.remove('bingo-player');
    hadBingo.current = false;
    setShowBingo(false);
    setPlayer(null);
    setPhase('name');
  }, []);

  const handleError = useCallback((e) => {
    if (e.status === 404) backToForm();
    else setError(e.message);
  }, [backToForm]);

  const toggle = useCallback(async (index) => {
    if (!player) return;
    setError('');
    try {
      const next = await api(`/api/players/${player.id}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index }),
      });
      setPlayer(next);
      const now = next.bingoLine !== null;
      if (now && !hadBingo.current) setShowBingo(true);
      hadBingo.current = now;
    } catch (e) {
      handleError(e);
    }
  }, [player, handleError]);

  const resetMarks = useCallback(async () => {
    if (!player || !window.confirm('Décocher toutes les cases de ta grille ?')) return;
    setError('');
    try {
      const next = await api(`/api/players/${player.id}/reset`, { method: 'POST' });
      hadBingo.current = false;
      setPlayer(next);
    } catch (e) {
      handleError(e);
    }
  }, [player, handleError]);

  const leave = useCallback(async () => {
    if (!player || !window.confirm('Retirer ta grille ? Tu quittes la liste des participants et ta progression est perdue.')) return;
    setError('');
    try {
      await api(`/api/players/${player.id}`, { method: 'DELETE' });
    } catch (e) {
      if (e.status !== 404) return setError(e.message);
    }
    backToForm();
  }, [player, backToForm]);

  if (phase === 'boot') return null;
  if (phase === 'name') return <NameForm onSubmit={join} busy={false} error={error} />;

  const total = gridSize * gridSize;
  const marked = new Set(player?.marked ?? []);
  const winning = new Set(player?.bingoLine ?? []);

  return (
    <div className="layout">
      <main className="board">
        <header className="board-head">
          <h1>Bingo<span className="dot">.</span></h1>
          {player && <p className="hello">{player.name} · {marked.size}/{total} cases</p>}
        </header>
        {phase === 'loading' || !player ? (
          <SkeletonGrid size={gridSize} />
        ) : (
          <div className="grid" role="grid" style={{ '--n': gridSize }} aria-label="Ta grille de bingo">
            {player.cells.map((cell, i) => (
              <Cell key={i} cell={cell} index={i} marked={marked.has(i)} winning={winning.has(i)} onToggle={toggle} />
            ))}
          </div>
        )}
        {error && phase === 'playing' && <p className="error" role="alert">{error}</p>}
        <footer className="board-foot">
          <ul className="legend" aria-label="Légende des types">
            {Object.entries(TYPE_LABELS).map(([key, label]) => (
              <li key={key}><span className={`corner legend-corner type-${key}`} aria-hidden="true" />{label}</li>
            ))}
            <li><span className="legend-shiny" aria-hidden="true" />Rare</li>
          </ul>
          {phase === 'playing' && player && (
            <div className="board-actions">
              <button className="button button-ghost" type="button" onClick={resetMarks} disabled={marked.size === 0}>Décocher tout</button>
              <button className="button button-ghost button-danger" type="button" onClick={leave}>Retirer ma grille</button>
            </div>
          )}
        </footer>
      </main>
      <Participants participants={participants} selfId={player?.id} total={total} />
      {showBingo && <BingoOverlay onClose={() => setShowBingo(false)} />}
    </div>
  );
}
