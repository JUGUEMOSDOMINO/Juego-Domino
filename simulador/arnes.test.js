const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { jugarPartida, RUTA_JUEGO } = require('./arnes');
const { auditarInformacion } = require('./trampas');
const { simular } = require('./simular');

test('una partida completa termina con meta alcanzada y sin fallos', () => {
  const m = jugarPartida({ semilla: 1 });
  assert.ok(Math.max(m.puntos.nos, m.puntos.ellos) >= 300);
  assert.deepStrictEqual([m.ilegales, m.errores], [[], []]);
});

test('misma semilla = misma partida; otra semilla = otra', () => {
  const a = jugarPartida({ semilla: 5, meta: 200 }), b = jugarPartida({ semilla: 5, meta: 200 }), c = jugarPartida({ semilla: 6, meta: 200 });
  assert.deepStrictEqual(a, b);
  assert.notDeepStrictEqual(a.puntos, c.puntos);
});

let cache;
const corrida = () => (cache ||= simular({ partidas: 150, semilla: 100, meta: 200 }));

test('150 partidas por enfrentamiento: ninguna jugada ilegal ni error de puntos; el autojuego por tiempo nunca se activa', () => {
  for (const r of corrida()) {
    assert.deepStrictEqual([r.nombre, r.ilegales, r.errores, r.tiempos, r.muestraFallos], [r.nombre, 0, 0, 0, []]);
  }
});

test('el bot del juego gana claro a las políticas simples', () => {
  const r = corrida();
  const por = Object.fromEntries(r.map((x) => [x.nombre, x.victoriasNos]));
  assert.ok(por['juego vs aleatoria'] > 0.7 && por['juego vs primera ficha'] > 0.7 && por['juego vs codiciosa'] > 0.6, JSON.stringify(por));
  assert.ok(por['juego vs juego'] > 0.35 && por['juego vs juego'] < 0.65, 'sesgo de asiento: ' + por['juego vs juego']);
});

test('trampas: los bots del juego deciden igual aunque cambien las fichas ocultas', () => {
  const r = auditarInformacion({ partidas: 25 });
  assert.ok(r.noTriviales > 300, 'muestra pequeña: ' + r.noTriviales);
  assert.deepStrictEqual(r.cambios, []);
});

test('trampas: el detector sí salta con un bot que mira la mano del rival (control positivo)', () => {
  const fuente = fs.readFileSync(RUTA_JUEGO, 'utf8');
  const ancla = 'score += suitCounts.at(newOpenEnd) * 6;';
  assert.ok(fuente.includes(ancla));
  const tramposo = fuente.replace(ancla, ancla + '\nif (state.hands.at((botIdx + 1) % 4).some(t => t.a === newOpenEnd || t.b === newOpenEnd)) score -= 50;');
  assert.ok(auditarInformacion({ partidas: 25, fuente: tramposo }).cambios.length > 0);
});
