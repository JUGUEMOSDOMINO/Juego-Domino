#!/usr/bin/env node
// Uso: node simulador/simular.js [--partidas 300] [--semilla 1] [--meta 300|200] [--json]
// Pareja "nos" = asientos 0 y 2; pareja "ellos" = 1 y 3. El juego solo tiene un nivel de bot ('juego').
const { jugarPartida } = require('./arnes');

const ENFRENTAMIENTOS = [
  { nombre: 'juego vs juego', pol: ['juego', 'juego', 'juego', 'juego'] },
  { nombre: 'juego vs aleatoria', pol: ['juego', 'aleatoria', 'juego', 'aleatoria'] },
  { nombre: 'juego vs primera ficha', pol: ['juego', 'primera', 'juego', 'primera'] },
  { nombre: 'juego vs codiciosa', pol: ['juego', 'codiciosa', 'juego', 'codiciosa'] },
];

const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (x) => (100 * x).toFixed(1) + '%';
function ic95(p, n) { const d = 1.96 * Math.sqrt((p * (1 - p)) / n); return '±' + (100 * d).toFixed(1); }

function resumir(nombre, partidas) {
  const manos = partidas.flatMap((p) => p.manos);
  const cuenta = (t) => manos.filter((h) => h.tipo === t).length;
  const gan = partidas.filter((p) => p.ganador === 'nos').length / partidas.length;
  return {
    nombre, partidas: partidas.length, victoriasNos: gan, ic: ic95(gan, partidas.length),
    manosPorPartida: media(partidas.map((p) => p.manos.length)),
    jugadasPorMano: media(manos.map((h) => h.jugadas)),
    pasesPorMano: media(manos.map((h) => h.pases)),
    dominio: cuenta('dominio') / manos.length, cierre: cuenta('cierre') / manos.length, empate: cuenta('empate') / manos.length,
    manosMin: Math.min(...manos.map((h) => h.jugadas)), manosMax: Math.max(...manos.map((h) => h.jugadas)),
    ilegales: partidas.reduce((s, p) => s + p.ilegales.length, 0),
    errores: partidas.reduce((s, p) => s + p.errores.length, 0),
    tiempos: partidas.reduce((s, p) => s + p.tiempos, 0),
    muestraFallos: partidas.flatMap((p) => [...p.ilegales, ...p.errores]).slice(0, 5),
  };
}

function simular({ partidas = 300, semilla = 1, meta = 300 } = {}) {
  return ENFRENTAMIENTOS.map((e) => {
    const res = [];
    for (let i = 0; i < partidas; i++) res.push(jugarPartida({ semilla: semilla + i, meta, politicas: e.pol }));
    return resumir(e.nombre, res);
  });
}

function tabla(r) {
  const f = (x) => x.toFixed(1);
  const filas = r.map((x) => `| ${x.nombre} | ${x.partidas} | ${pct(x.victoriasNos)} (${x.ic}) | ${f(x.manosPorPartida)} | ${f(x.jugadasPorMano)} (${x.manosMin}-${x.manosMax}) | ${f(x.pasesPorMano)} | ${pct(x.dominio)} / ${pct(x.cierre)} / ${pct(x.empate)} | ${x.ilegales} | ${x.errores} |`);
  return ['| Enfrentamiento (nos = bot del juego) | Partidas | Victorias nos (IC95) | Manos/partida | Jugadas/mano (mín-máx) | Pases/mano | Dominio / cierre / empate | Jugadas ilegales | Errores de puntos |', '|---|---|---|---|---|---|---|---|---|', ...filas].join('\n');
}

if (require.main === module) {
  const a = process.argv.slice(2);
  const arg = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? Number(a[i + 1]) : d; };
  const r = simular({ partidas: arg('partidas', 300), semilla: arg('semilla', 1), meta: arg('meta', 300) });
  console.log(a.includes('--json') ? JSON.stringify(r, null, 2) : tabla(r));
}

module.exports = { simular, tabla, resumir, ENFRENTAMIENTOS };
