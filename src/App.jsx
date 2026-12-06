import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// Types libres (pris dans quotes.json) : la couleur dépend de la position du type, en boucle sur TONES
const TONES = 6;
const toneOf = (types, type) => {
  const i = types.indexOf(type);
  return i < 0 ? null : i % TONES;
};
const typeLabel = (type) => (type ? type[0].toUpperCase() + type.slice(1) : '');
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

// null tant que la première liste n'est pas arrivée ; onReset : partie remise à zéro depuis /reset
function useParticipants(onReset) {
  const [participants, setParticipants] = useState(null);
  const onResetRef = useRef(onReset);
  onResetRef.current = onReset;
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
        if (msg.type === 'reset') onResetRef.current?.();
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

// Notifications : un autre joueur passe en bingo entre deux listes reçues.
// La première liste sert de référence (pas de notification pour les bingos déjà faits).
const TOAST_MS = 5000;
const MAX_TOASTS = 3;

function useBingoToasts(participants, selfId) {
  const [toasts, setToasts] = useState([]);
  const previous = useRef(null);
  const nextId = useRef(0);
  useEffect(() => {
    if (!participants) return;
    const prev = previous.current;
    previous.current = new Map(participants.map((p) => [p.id, p.bingo]));
    if (!prev) return;
    const fresh = participants
      .filter((p) => p.bingo && !prev.get(p.id) && p.id !== selfId)
      .map((p) => ({ id: ++nextId.current, name: p.name }));
    if (fresh.length) setToasts((list) => [...list, ...fresh].slice(-MAX_TOASTS));
  }, [participants, selfId]);
  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  return [toasts, dismiss];
}

// Thème clair/sombre : index.html pose data-theme avant le premier affichage.
// Sans choix enregistré, on suit le thème du système, y compris s'il change en cours de route.
const THEME_KEY = 'bingo-theme';
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme
    || (darkQuery.matches ? 'dark' : 'light'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const onChange = (e) => {
      if (!storage.get(THEME_KEY)) setTheme(e.matches ? 'dark' : 'light');
    };
    darkQuery.addEventListener('change', onChange);
    return () => darkQuery.removeEventListener('change', onChange);
  }, []);
  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    storage.set(THEME_KEY, next);
    setTheme(next);
  }, [theme]);
  return [theme, toggleTheme];
}

// Icônes des boutons (tracés du design)
const CHECK_PATH = 'M4 12.5l5 5L20 6.5';
const Icon = ({ paths }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">{paths.map((d) => <path key={d} d={d} />)}</svg>
);
const RESET_ICON = ['M3 12a9 9 0 1 0 3-6.7', 'M3 4v5h5'];
const TRASH_ICON = ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'];
const SUN_ICON = [
  'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', 'M12 2v2', 'M12 20v2', 'M2 12h2', 'M20 12h2',
  'M4.9 4.9l1.4 1.4', 'M17.7 17.7l1.4 1.4', 'M4.9 19.1l1.4-1.4', 'M17.7 6.3l1.4-1.4',
];
const MOON_ICON = ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'];

// Affiche l'icône du thème vers lequel on bascule
function ThemeToggle({ theme, onToggle, className = '' }) {
  const toLight = theme === 'dark';
  const label = toLight ? 'Passer au thème clair' : 'Passer au thème sombre';
  return (
    <button className={`btn btn-soft btn-icon ${className}`.trim()} type="button" onClick={onToggle} aria-label={label} title={label}>
      <Icon paths={toLight ? SUN_ICON : MOON_ICON} />
    </button>
  );
}

// Aperçu décoratif de l'accueil (3×3 incliné)
const PREVIEW = [
  { text: '« Pour hier »', tone: 0 },
  { text: 'Tu es en muet', tone: 0 },
  { text: 'Le Wi-Fi lâche pendant la démo', tone: 1, marked: true },
  { text: 'Question rapide…', tone: 0, marked: true },
  { text: 'Un lien de visio qui fonctionne du premier coup', tone: 0, shiny: true },
  { text: '« On verra ça en V2 »', tone: 0 },
  { text: 'On refait le tour de table', tone: 1 },
  { text: '« Ça devrait être rapide »', tone: 0, marked: true },
  { text: 'Je partage mon écran', tone: 0 },
];

const Done = () => (
  <span className="done" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={CHECK_PATH} /></svg></span>
);
const Sparks = () => ['s1', 's2', 's3'].map((s) => <span key={s} className={`spark ${s}`} aria-hidden="true" />);

const cellClasses = (cell, tone, marked, winning) => [
  'cell',
  cell.free ? 'free' : `tone-${tone ?? 'none'}`,
  cell.shiny && 'shiny',
  marked && 'marked',
  winning && 'winning',
].filter(Boolean).join(' ');

function NameForm({ onSubmit, busy, error, notice, themeToggle }) {
  const [name, setName] = useState('');
  return (
    <div className="welcome">
      {themeToggle}
      <div className="welcome-inner">
        <main className="welcome-main">
          <h1 className="welcome-title">Bingod<span className="dot">.</span></h1>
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
            {notice && !error && <p className="notice" role="status">{notice}</p>}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn" type="submit" disabled={busy || !name.trim()}>Rejoindre la partie</button>
          </form>
        </main>
        <div className="welcome-preview" aria-hidden="true">
          <div className="grid" style={{ '--n': 3 }}>
            {PREVIEW.map((cell) => (
              <div key={cell.text} className={cellClasses(cell, cell.tone, cell.marked, false)}>
                {cell.shiny && <Sparks />}
                {cell.marked && <Done />}
                <span className="cell-text">{cell.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SkeletonGrid({ size }) {
  return (
    <div className="grid" style={{ '--n': size }} aria-busy="true" aria-label="Génération de ta grille">
      {Array.from({ length: size * size }, (_, i) => <div key={i} className="cell skeleton" />)}
    </div>
  );
}

function Cell({ cell, tone, index, marked, winning, onToggle }) {
  const classes = cellClasses(cell, tone, marked, winning);
  if (cell.free) {
    return (
      <div className={classes} role="img" aria-label="Case libre, toujours cochée">
        <Done />
      </div>
    );
  }
  // Rare : le reflet et l'inclinaison suivent le pointeur
  const onMove = (e) => {
    if (!cell.shiny) return;
    const t = e.currentTarget;
    const rect = t.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    t.style.setProperty('--mx', `${x * 100}%`);
    t.style.setProperty('--my', `${y * 100}%`);
    t.style.setProperty('--rx', `${(x - 0.5) * 16}deg`);
    t.style.setProperty('--ry', `${(0.5 - y) * 16}deg`);
  };
  const onLeave = (e) => {
    if (!cell.shiny) return;
    const t = e.currentTarget;
    t.style.setProperty('--rx', '0deg');
    t.style.setProperty('--ry', '0deg');
    t.style.setProperty('--mx', '50%');
    t.style.setProperty('--my', '50%');
  };
  const label = `${[typeLabel(cell.type), cell.shiny && 'Rare'].filter(Boolean).join(' · ') || 'Case'} : ${cell.text}`;
  return (
    <button
      type="button"
      className={classes}
      aria-label={label}
      aria-pressed={marked}
      onClick={() => onToggle(index)}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      {cell.shiny && <Sparks />}
      {marked && <Done />}
      <span className="cell-text">{cell.text}</span>
    </button>
  );
}

function Participants({ participants, selfId, total }) {
  return (
    <aside className="card participants" aria-label="Participants">
      <h2>Participants <span className="count">{participants.length}</span></h2>
      <ul>
        {participants.map((p) => (
          <li key={p.id} className={[p.id === selfId && 'self', p.bingo && 'is-bingo'].filter(Boolean).join(' ') || undefined}>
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

// Notification : surgit du bas, confettis projetés au-dessus ; un clic la ferme
function Toast({ toast, onDismiss }) {
  const bits = useMemo(
    () => Array.from({ length: 22 }, (_, i) => ({
      left: 10 + Math.random() * 80,
      x: (Math.random() * 2 - 1) * 120,
      y: -(50 + Math.random() * 90),
      r: (Math.random() * 2 - 1) * 540,
      delay: 120 + Math.random() * 160,
      w: 6 + Math.round(Math.random() * 3),
      h: 9 + Math.round(Math.random() * 6),
      color: i % 7,
    })),
    [],
  );
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);
  return (
    <div className="toast">
      {bits.map((b, i) => (
        <span
          key={i}
          className={`toast-conf k${b.color}`}
          aria-hidden="true"
          style={{
            left: `${b.left}%`, width: b.w, height: b.h, animationDelay: `${b.delay}ms`,
            '--x': `${b.x}px`, '--y': `${b.y}px`, '--r': `${b.r}deg`,
          }}
        />
      ))}
      <button className="toast-card" type="button" onClick={() => onDismiss(toast.id)} title="Fermer">
        <span className={`avatar tint-${(toast.name.charCodeAt(0) || 0) % 3}`} aria-hidden="true">{toast.name[0]?.toUpperCase()}</span>
        <span className="toast-name">{toast.name}</span>
        <span className="toast-bingo">BINGO{'\u00a0'}!!!</span>
      </button>
    </div>
  );
}

function Toasts({ toasts, onDismiss }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => <Toast key={t.id} toast={t} onDismiss={onDismiss} />)}
    </div>
  );
}

function BingoOverlay({ onClose }) {
  const pieces = useMemo(
    () => Array.from({ length: 60 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.4,
      duration: 2.6 + Math.random() * 2,
      w: 8 + Math.round(Math.random() * 4),
      h: 14 + Math.round(Math.random() * 8),
      color: i % 7,
      dir: i % 3,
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
      <span className="ring" aria-hidden="true" />
      <span className="ring ring-2" aria-hidden="true" />
      {pieces.map((p, i) => (
        <div
          key={i}
          className={`conf d${p.dir}`}
          aria-hidden="true"
          style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s` }}
        >
          <span className={`piece k${p.color}`} style={{ width: p.w, height: p.h }} />
        </div>
      ))}
      <div className="overlay-content">
        <h2 className="overlay-word" aria-label="Bingo !">
          {'BINGO!'.split('').map((l, i) => <span key={i} aria-hidden="true" style={{ animationDelay: `${i * 90}ms` }}>{l}</span>)}
        </h2>
        <p className="overlay-sub">Une ligne complète.</p>
        <button className="btn" type="button" onClick={onClose} autoFocus>Continuer</button>
      </div>
    </div>
  );
}

// Page /reset : remise à zéro de toute la partie, protégée par BINGO_RESET_PASSWORD
function ResetPage({ themeToggle }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError('');
    try {
      const result = await api('/api/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      setRemoved(result.removed);
      setPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="welcome">
      {themeToggle}
      <div className="welcome-inner">
        <main className="welcome-main">
          <h1 className="welcome-title">Bingod<span className="dot">.</span></h1>
          <p className="welcome-sub">Remise à zéro de la partie : toutes les grilles sont supprimées et chacun ressaisit son prénom.</p>
          {removed === null ? (
            <form className="card welcome-form" onSubmit={submit}>
              <label htmlFor="reset-password" className="label">Mot de passe</label>
              <input
                id="reset-password"
                className="input"
                type="password"
                value={password}
                autoFocus
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
              />
              {error && <p className="error" role="alert">{error}</p>}
              <button className="btn btn-dark" type="submit" disabled={busy || !password}>
                <Icon paths={RESET_ICON} />Tout remettre à zéro
              </button>
            </form>
          ) : (
            <div className="card welcome-form">
              <p className="notice" role="status">
                Partie remise à zéro : {removed} grille{removed > 1 ? 's' : ''} supprimée{removed > 1 ? 's' : ''}.
              </p>
              <a className="btn" href="/">Retour au bingo</a>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const themeToggle = <ThemeToggle theme={theme} onToggle={toggleTheme} className="welcome-theme" />;
  if (window.location.pathname.replace(/\/+$/, '') === '/reset') return <ResetPage themeToggle={themeToggle} />;
  return <Game theme={theme} toggleTheme={toggleTheme} themeToggle={themeToggle} />;
}

function Game({ theme, toggleTheme, themeToggle }) {
  const [gridSize, setGridSize] = useState(5);
  const [types, setTypes] = useState([]);
  const [player, setPlayer] = useState(null);
  const [phase, setPhase] = useState('boot'); // boot | name | loading | playing
  const [error, setError] = useState('');
  const [showBingo, setShowBingo] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [notice, setNotice] = useState('');
  const hadBingo = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const config = await api('/api/config');
        setGridSize(config.gridSize);
        setTypes(config.types ?? []);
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
    setNotice('');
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

  // Grille supprimée (autre onglet, serveur redémarré, remise à zéro) : retour au formulaire
  const backToForm = useCallback(() => {
    storage.remove('bingo-player');
    setError('');
    hadBingo.current = false;
    setShowBingo(false);
    setConfirmLeave(false);
    setPlayer(null);
    setPhase('name');
  }, []);

  // Remise à zéro depuis /reset (message du WebSocket) : chacun ressaisit son prénom
  const onReset = useCallback(() => {
    if (!storage.get('bingo-player')) return;
    backToForm();
    setNotice('La partie a été remise à zéro : ressaisis ton prénom pour recevoir une nouvelle grille.');
  }, [backToForm]);
  const participants = useParticipants(onReset);
  const [toasts, dismissToast] = useBingoToasts(participants, player?.id);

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
    if (!player) return;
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
    if (!player) return;
    setError('');
    try {
      await api(`/api/players/${player.id}`, { method: 'DELETE' });
    } catch (e) {
      if (e.status !== 404) {
        setConfirmLeave(false);
        return setError(e.message);
      }
    }
    backToForm();
  }, [player, backToForm]);

  if (phase === 'boot') return null;
  if (phase === 'name') {
    return (
      <NameForm
        onSubmit={join}
        busy={false}
        error={error}
        notice={notice}
        themeToggle={themeToggle}
      />
    );
  }

  const total = gridSize * gridSize;
  const marked = new Set(player?.marked ?? []);
  const winning = new Set(player?.bingoLine ?? []);
  const freeCount = player?.cells.filter((c) => c.free).length ?? 0;

  return (
    <div className="layout">
      <main className="board">
        <header className="board-head">
          <h1>Bingod<span className="dot">.</span></h1>
          <div className="board-meta">
            {player && <p className="hello">{player.name} · {marked.size}/{total} cases</p>}
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>
        </header>
        {phase === 'loading' || !player ? (
          <SkeletonGrid size={gridSize} />
        ) : (
          <div className="grid" role="group" style={{ '--n': gridSize }} aria-label="Ta grille de bingo">
            {player.cells.map((cell, i) => (
              <Cell key={i} cell={cell} tone={toneOf(types, cell.type)} index={i} marked={marked.has(i)} winning={winning.has(i)} onToggle={toggle} />
            ))}
          </div>
        )}
        {error && phase === 'playing' && <p className="error" role="alert">{error}</p>}
        <footer className="board-foot">
          <ul className="legend" aria-label="Légende des types">
            {types.map((type) => (
              <li key={type}><span className={`sw tone-${toneOf(types, type)}`} aria-hidden="true" />{typeLabel(type)}</li>
            ))}
            <li><span className="legend-shiny" aria-hidden="true" />Rare</li>
          </ul>
          {phase === 'playing' && player && (
            <div className="board-actions">
              {confirmLeave ? (
                <>
                  <span className="confirm-text">Retirer ta grille et quitter la partie ?</span>
                  <button className="btn btn-dark" type="button" onClick={leave}>Retirer</button>
                  <button className="btn btn-ghost" type="button" onClick={() => setConfirmLeave(false)} autoFocus>Annuler</button>
                </>
              ) : (
                <>
                  <button className="btn btn-soft" type="button" onClick={resetMarks} disabled={marked.size <= freeCount}>
                    <Icon paths={RESET_ICON} />Réinitialiser ma grille
                  </button>
                  <button className="btn btn-soft" type="button" onClick={() => setConfirmLeave(true)}>
                    <Icon paths={TRASH_ICON} />Retirer ma grille
                  </button>
                </>
              )}
            </div>
          )}
        </footer>
      </main>
      <Participants participants={participants ?? []} selfId={player?.id} total={total} />
      <Toasts toasts={toasts} onDismiss={dismissToast} />
      {showBingo && <BingoOverlay onClose={() => setShowBingo(false)} />}
    </div>
  );
}
