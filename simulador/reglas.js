// Reglas del reglamento FED (2017) escritas aparte del juego, para comprobarlo desde fuera.
// Asientos: 0 = humano, 1 = rival derecha, 2 = compañero, 3 = rival izquierda.
const suma = (mano) => mano.reduce((s, t) => s + t.a + t.b, 0);
const parejaDe = (asiento) => (asiento % 2 === 0 ? 'nos' : 'ellos');

// Art. 18 y art. 1: tantos de una mano. Dominio: gana la pareja del que sale; cierre: gana la de menos puntos; empate: 0.
function puntuarMano({ manos, tipo, ganador }) {
  const total = manos.reduce((s, m) => s + suma(m), 0);
  if (tipo === 'dominio') return { pareja: parejaDe(ganador), tantos: total };
  const nos = suma(manos[0]) + suma(manos[2]);
  const ellos = suma(manos[1]) + suma(manos[3]);
  if (nos === ellos) return { pareja: null, tantos: 0 };
  return { pareja: nos < ellos ? 'nos' : 'ellos', tantos: total };
}

const puedeJugar = (mano, izq, der) =>
  izq === null || mano.some((t) => t.a === izq || t.b === izq || t.a === der || t.b === der);

const bloqueado = (manos, izq, der) => manos.every((m) => !puedeJugar(m, izq, der));

// Art. 8.13: con extremos iguales se juega por la derecha del jugador. La correspondencia asiento→lado es la del juego.
function ladoValido(ficha, lado, izq, der, asiento) {
  const extremo = lado === 'left' ? izq : der;
  if (ficha.a !== extremo && ficha.b !== extremo) return false;
  if (izq === der) return lado === (asiento === 0 || asiento === 3 ? 'right' : 'left');
  return true;
}

module.exports = { suma, parejaDe, puntuarMano, puedeJugar, bloqueado, ladoValido };
