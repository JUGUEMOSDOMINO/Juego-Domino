// Ejecuta el mesa-domino.js REAL sin navegador (DOM de mentira, reloj virtual, azar con semilla).
// No modifica el archivo del juego: inserta ganchos solo en la copia que se carga en memoria.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = require('./reglas');

const RUTA_JUEGO = path.join(__dirname, '..', 'mesa-domino.js');

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Puntos de inserción en la copia en memoria. Si el juego cambia y alguno no existe, se falla alto y claro.
const GANCHOS = [
  ['function beginTurn() {', 'if (globalThis.__spy && __spy.turno(state.currentTurn)) return;'],
  ['function playTile(playerIdx, tileIndex, side) {', 'if (__spy.jugada(playerIdx, tileIndex, side)) return;'],
  ['function passTurn(playerIdx, byTimeout) {', 'if (__spy.paso(playerIdx, byTimeout)) return;'],
  ['function handleHandWinByDomino(winnerIdx) {', '__spy.fin("dominio", winnerIdx);'],
  ['function handleHandClosed() {', '__spy.fin("cierre", -1);'],
  ['function handleTimeoutAutoPlay() {', '__spy.tiempo();'],
];
const EXPOSICION =
  'globalThis.__juego = { state, plan: planAndExecuteBotTurn, hasClosingMove, canPlayTile, play: playTile, pass: passTurn, getValidSides, target: () => TARGET_SCORE };';

function prepararFuente(fuente) {
  let src = fuente;
  for (const [ancla, codigo] of GANCHOS) {
    if (!src.includes(ancla)) throw new Error('El juego cambió: no encuentro «' + ancla + '»');
    src = src.replace(ancla, ancla + '\n' + codigo);
  }
  const fin = src.lastIndexOf('\n});');
  if (fin < 0) throw new Error('El juego cambió: no encuentro el cierre de DOMContentLoaded');
  return src.slice(0, fin) + '\n' + EXPOSICION + src.slice(fin);
}

class Clases {
  constructor() { this.s = new Set(); }
  add(c) { this.s.add(c); } remove(c) { this.s.delete(c); } contains(c) { return this.s.has(c); }
  toggle(c, f) { f ? this.s.add(c) : this.s.delete(c); }
}
class Elemento {
  constructor() {
    this.children = []; this.listeners = {}; this.style = {}; this.dataset = {}; this.className = ''; this.textContent = '';
    this.value = ''; this.clientWidth = 700; this.clientHeight = 400; this.scrollTop = 0; this.scrollHeight = 0; this._html = null;
    this.classList = new Clases();
  }
  get innerHTML() { return this._html !== null ? this._html : String(this.textContent).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  set innerHTML(v) { this._html = v; if (v === '') { this.children = []; this._html = null; this.textContent = ''; } }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  querySelectorAll() { return []; } focus() {} setCustomValidity() {} reportValidity() {}
  click() { (this.listeners.click || []).forEach((f) => f()); }
}
const crearElemento = () => new Elemento();

function relojVirtual() {
  let ahora = 0, seq = 0;
  const cola = new Map();
  const nuevo = (fn, ms, repite) => { const id = ++seq; cola.set(id, { id, fn, t: ahora + ms, ms, repite, orden: id }); return id; };
  const siguiente = () => { let m = null; for (const x of cola.values()) if (!m || x.t < m.t || (x.t === m.t && x.orden < m.orden)) m = x; return m; };
  return {
    setTimeout: (fn, ms = 0) => nuevo(fn, ms, false),
    setInterval: (fn, ms = 0) => nuevo(fn, ms, true),
    clear: (id) => { cola.delete(id); },
    ejecutar(id) { const x = cola.get(id); if (x) { cola.delete(id); x.fn(); } },
    paso() {
      const x = siguiente();
      if (!x) return false;
      ahora = x.t;
      if (x.repite) { x.t = ahora + x.ms; x.orden = ++seq; } else cola.delete(x.id);
      x.fn();
      return true;
    },
    get ahora() { return ahora; },
  };
}

// Directivas: opts.fuente (texto alternativo del juego, para pruebas de sensibilidad), opts.semilla.
function cargarJuego({ semilla = 1, meta = 300, fuente = fs.readFileSync(RUTA_JUEGO, 'utf8') } = {}) {
  const reloj = relojVirtual();
  const elementos = {};
  const almacen = { domino_target_score: String(meta) }; // el juego lee aquí la meta (200/300)
  const dom = [];
  const doc = {
    getElementById: (id) => (elementos[id] ||= crearElemento()),
    createElement: () => crearElemento(),
    addEventListener: (t, f) => { if (t === 'DOMContentLoaded') dom.push(f); },
    visibilityState: 'visible',
  };
  const azar = mulberry32(semilla);
  const sandbox = {
    document: doc, console, innerWidth: 1200,
    localStorage: { getItem: (k) => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: (k) => { delete almacen[k]; } },
    setTimeout: reloj.setTimeout, setInterval: reloj.setInterval, clearTimeout: reloj.clear, clearInterval: reloj.clear,
    addEventListener() {},
    Math: Object.assign(Object.create(Math), { random: azar }),
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(prepararFuente(fuente), sandbox, { filename: 'mesa-domino.js' });
  dom.forEach((f) => f());
  return { sandbox, reloj, elementos, almacen, juego: sandbox.__juego, azar };
}

const POLITICAS = {
  // Elige entre las jugadas legales con las funciones del propio juego. Reciben {mano, movs, rng}.
  aleatoria: ({ movs, rng }) => movs[Math.floor(rng() * movs.length)],
  primera: ({ movs }) => movs[0], // lo que haría el autojuego al agotarse el tiempo
  codiciosa: ({ movs, mano }) => movs.reduce((m, x) => (mano[x.idx].a + mano[x.idx].b > mano[m.idx].a + mano[m.idx].b ? x : m)),
};

// Juega UNA partida completa (hasta la meta). politicas[asiento] = 'juego' | nombre de POLITICAS.
// 'juego' = lógica de bot del propio juego (en el asiento 0, donde normalmente juega una persona, se invoca la misma función).
function jugarPartida({ semilla = 1, meta = 300, politicas = ['juego', 'juego', 'juego', 'juego'], fuente, sondeo = null, maxManos = 200 } = {}) {
  const J = cargarJuego({ semilla, meta, fuente });
  const { juego, reloj, sandbox, elementos } = J;
  const st = juego.state;
  const rngPol = mulberry32(semilla ^ 0x9e3779b9);
  const m = { semilla, meta, manos: [], ilegales: [], errores: [], jugadas: 0, pases: 0, tiempos: 0, ganador: null, puntos: null };
  let mano = null, pend = null, dry = null;
  const clonar = (x) => JSON.parse(JSON.stringify(x));
  const lado = (p) => (st.board.length ? st.leftEnd : null);

  const movs = (p) => {
    const r = [];
    st.hands[p].forEach((t, idx) => { if (juego.canPlayTile(t)) juego.getValidSides(t, p).forEach((side) => r.push({ idx, side })); });
    return r;
  };

  sandbox.__spy = {
    turno(p) {
      if (dry || !st.gameActive) return false;
      if (sondeo) sondeo(p, { J, st, juego, reloj, clonar, ponerDry: (f) => { dry = f; } });
      const pol = politicas[p];
      if (pol === 'juego' && p !== 0) return false;
      if (pol === 'juego') {
        reloj.clear(st.botTimeout);
        juego.plan(0, juego.hasClosingMove(0));
        return true;
      }
      const lista = movs(p);
      if (!lista.length) reloj.setTimeout(() => juego.pass(p, false), 0);
      else {
        const mv = POLITICAS[pol]({ movs: lista, mano: st.hands[p], rng: rngPol });
        reloj.setTimeout(() => juego.play(p, mv.idx, mv.side), 0);
      }
      return true;
    },
    jugada(p, idx, side) {
      if (dry) { dry({ tipo: 'juega', idx, ficha: { ...st.hands[p][idx] }, side }); return true; }
      m.jugadas++;
      const t = st.hands[p][idx];
      const fallo = (txt) => m.ilegales.push(txt + ' (asiento ' + p + ')');
      if (p !== st.currentTurn) fallo('juega fuera de turno');
      else if (!t) fallo('ficha inexistente');
      else if (st.board.length && !R.ladoValido(t, side, st.leftEnd, st.rightEnd, p)) fallo('ficha ' + t.a + '|' + t.b + ' por ' + side + ' con extremos ' + st.leftEnd + '/' + st.rightEnd);
      if (st.hands.flat().length + st.board.length !== 28) m.errores.push('fichas totales distintas de 28');
      if (mano) mano.jugadas++;
      return false;
    },
    paso(p) {
      if (dry) { dry({ tipo: 'pasa' }); return true; }
      m.pases++;
      if (mano) mano.pases++;
      if (R.puedeJugar(st.hands[p], lado(p), st.rightEnd)) m.ilegales.push('pasa con ficha jugable (asiento ' + p + ')');
      return false;
    },
    tiempo() { m.tiempos++; },
    fin(tipo, ganador) {
      pend = { tipo, ganador, manos: clonar(st.hands), antes: { ...st.scores }, izq: st.leftEnd, der: st.rightEnd };
    },
  };

  const verificarMano = () => {
    const esp = R.puntuarMano(pend);
    const dNos = st.scores.us - pend.antes.us, dEllos = st.scores.them - pend.antes.them;
    const eNos = esp.pareja === 'nos' ? esp.tantos : 0, eEllos = esp.pareja === 'ellos' ? esp.tantos : 0;
    if (dNos !== eNos || dEllos !== eEllos) m.errores.push('tantos: esperado ' + eNos + '/' + eEllos + ', juego ' + dNos + '/' + dEllos);
    if (pend.tipo === 'dominio' && pend.manos[pend.ganador].length) m.errores.push('dominio con fichas en mano');
    if (pend.tipo === 'cierre' && !R.bloqueado(pend.manos, pend.izq, pend.der)) m.errores.push('cierre sin tranque real');
    mano.tipo = pend.tipo === 'cierre' && !esp.pareja ? 'empate' : pend.tipo;
    m.manos.push(mano);
    pend = null; mano = null;
  };

  elementos['player-alias'].value = 'Prueba';
  elementos['btn-start-game'].click();
  let pasos = 0;
  while (true) {
    if (!reloj.paso()) { m.errores.push('reloj vacío sin fin de partida'); break; }
    if (++pasos > 3e6) { m.errores.push('partida sin terminar (bucle)'); break; }
    if (!mano && st.gameActive) mano = { jugadas: 0, pases: 0, tipo: null };
    if (pend && !st.gameActive) {
      verificarMano();
      if (st.scores.us >= juego.target() || st.scores.them >= juego.target()) break;
      if (m.manos.length >= maxManos) { m.errores.push('demasiadas manos'); break; }
      elementos['btn-next-hand'].click();
    }
  }
  m.puntos = { nos: st.scores.us, ellos: st.scores.them };
  m.ganador = st.scores.us > st.scores.them ? 'nos' : 'ellos';
  return m;
}

module.exports = { mulberry32, prepararFuente, cargarJuego, jugarPartida, POLITICAS, RUTA_JUEGO };
