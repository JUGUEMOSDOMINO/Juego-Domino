// Prueba de información oculta: en cada turno de bot se repite su decisión con las fichas de los
// demás barajadas entre las fichas que ese bot no puede ver (ni en mesa ni en su mano).
// Si la decisión cambia, el bot usa información que un jugador sin trampas no tiene.
const { jugarPartida, mulberry32 } = require('./arnes');

function auditarInformacion({ fuente, partidas = 20, permutaciones = 3, semilla = 1 } = {}) {
  const r = { decisiones: 0, noTriviales: 0, cambios: [] };
  const rng = mulberry32(semilla * 7919);
  const sondeo = (p, { st, juego, reloj, ponerDry }) => {
    const decidir = () => {
      let d = null;
      ponerDry((x) => { d = x; });
      juego.plan(p, juego.hasClosingMove(p));
      reloj.ejecutar(st.botTimeout);
      ponerDry(null);
      return d && (d.tipo === 'pasa' ? 'pasa' : d.ficha.a + '|' + d.ficha.b + ' ' + d.side);
    };
    const real = st.hands.map((h) => h.map((t) => ({ ...t })));
    const base = decidir();
    const visibles = new Set([...st.board.map((t) => t.left + '|' + t.right), ...st.board.map((t) => t.right + '|' + t.left), ...real[p].map((t) => t.a + '|' + t.b)]);
    const ocultas = real.flatMap((h, i) => (i === p ? [] : h));
    const nLegales = real[p].filter((t) => juego.canPlayTile(t)).length;
    r.decisiones++;
    if (nLegales > 1) r.noTriviales++;
    for (let k = 0; k < permutaciones; k++) {
      const mezcla = ocultas.map((t) => ({ ...t }));
      for (let i = mezcla.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [mezcla[i], mezcla[j]] = [mezcla[j], mezcla[i]]; }
      let o = 0;
      st.hands = real.map((h, i) => (i === p ? h : h.map(() => mezcla[o++])));
      const alt = decidir();
      st.hands = real;
      if (alt !== base) r.cambios.push({ asiento: p, base, alt, mano: real[p].map((t) => t.a + '|' + t.b).join(' ') });
    }
    void visibles;
  };
  for (let i = 0; i < partidas; i++) jugarPartida({ semilla: semilla + i, meta: 200, fuente, sondeo });
  return r;
}

module.exports = { auditarInformacion };
