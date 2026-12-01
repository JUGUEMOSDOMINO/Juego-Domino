const test = require('node:test');
const assert = require('node:assert');
const R = require('./reglas');
const t = (a, b) => ({ a, b });

test('art. 18: dominio, la pareja ganadora suma todas las fichas que quedan, también las suyas', () => {
  const manos = [[], [t(6, 6), t(1, 2)], [t(0, 1)], [t(3, 4)]]; // 0, 15, 1, 7 = 23
  assert.deepStrictEqual(R.puntuarMano({ manos, tipo: 'dominio', ganador: 0 }), { pareja: 'nos', tantos: 23 });
  assert.deepStrictEqual(R.puntuarMano({ manos, tipo: 'dominio', ganador: 3 }), { pareja: 'ellos', tantos: 23 });
});

test('art. 1 y 18: cierre, gana la pareja con menos puntos y suma todo; empate = 0 tantos', () => {
  const gana = [[t(1, 1)], [t(6, 5)], [t(0, 1)], [t(4, 4)]]; // nos 3, ellos 19
  assert.deepStrictEqual(R.puntuarMano({ manos: gana, tipo: 'cierre' }), { pareja: 'nos', tantos: 22 });
  const empate = [[t(2, 2)], [t(3, 1)], [t(0, 0)], [t(2, 2)]]; // nos 4, ellos 8 -> no; ajustamos
  empate[1] = [t(2, 0)]; empate[3] = [t(1, 1)]; // nos 4, ellos 4
  assert.deepStrictEqual(R.puntuarMano({ manos: empate, tipo: 'cierre' }), { pareja: null, tantos: 0 });
});

test('art. 8.13: con extremos iguales solo vale el lado de la derecha del jugador', () => {
  assert.ok(R.ladoValido(t(3, 5), 'right', 3, 3, 0));
  assert.ok(!R.ladoValido(t(3, 5), 'left', 3, 3, 0));
  assert.ok(R.ladoValido(t(3, 5), 'left', 3, 3, 1));
  assert.ok(R.ladoValido(t(3, 5), 'left', 3, 4, 0) && R.ladoValido(t(3, 5), 'right', 5, 3, 0));
  assert.ok(!R.ladoValido(t(1, 2), 'left', 3, 4, 0));
});

test('tranque: nadie puede jugar', () => {
  assert.ok(R.bloqueado([[t(1, 2)], [t(0, 5)], [t(2, 2)], [t(5, 5)]], 3, 4));
  assert.ok(!R.bloqueado([[t(1, 2)], [t(0, 5)], [t(3, 2)], [t(5, 5)]], 3, 4));
});
