/* Multijugador por turnos para los juegos de la sala (se inyecta en cada juego).
 *
 * Modelo "lockstep": todos los teléfonos ejecutan el mismo motor con la misma semilla.
 * Cada jugada se manda como una acción; el "conductor" (el primer jugador conectado)
 * es el único que las numera (seq) y las publica, así todos las aplican en el mismo orden.
 * - El conductor también mueve a los bots (en la demo) y juega por quien se desconecta (tiempo agotado).
 * - Los demás envían su jugada al conductor como "intento".
 *
 * Configuración (query `mp`, JSON): { seats:[{name,id,kind:'me'|'remote'|'bot'}], driver:bool, seed:number, me:number }
 * Sin `mp` el juego funciona solo en este dispositivo: tú + bots.
 */
(function () {
  var q = new URLSearchParams(window.__GAME_QUERY__ || location.search);
  var cfg = null;
  try { cfg = JSON.parse(q.get('mp') || 'null'); } catch (e) { cfg = null; }
  var on = !!(cfg && cfg.seats && cfg.seats.length >= 2);
  var seed = (cfg && cfg.seed) | 0 || ((Math.random() * 2147483647) | 0);
  var TURN_MS = (cfg && cfg.turnMs) || 30000;
  var TEST = !!(cfg && cfg.test); // solo para pruebas automáticas: el conductor juega por todos

  function post(d) {
    d = Object.assign({ source: 'juegos' }, d);
    var s = JSON.stringify(d);
    try { if (window.ReactNativeWebView) return window.ReactNativeWebView.postMessage(s); } catch (e) {}
    try { if (window.parent !== window) window.parent.postMessage(d, '*'); } catch (e) {}
  }

  var M = {
    on: on,
    seats: on ? cfg.seats : null,
    driver: on ? !!cfg.driver : true,
    me: on ? (typeof cfg.me === 'number' ? cfg.me : cfg.seats.findIndex(function (s) { return s.kind === 'me'; })) : 0,
    applied: 0,
    next: 0,
    busy: true,
    waitingFor: -1,
    h: null,
    buf: {},
    timer: null,
    over: false,
  };
  M.spectator = on && M.me < 0;
  /** El anfitrión permitió que los espectadores vean las cartas/fichas de todos. */
  M.showHands = on && !!cfg.showHands;

  // Generador aleatorio con semilla (mulberry32): mismo resultado en todos los teléfonos.
  M.rand = function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  M.kind = function (i) { return on ? (M.seats[i] && M.seats[i].kind) || 'remote' : i === 0 ? 'me' : 'bot'; };
  M.name = function (i, fallback) { return on ? (M.kind(i) === 'me' ? 'Tú' : (M.seats[i] && M.seats[i].name) || fallback) : fallback; };
  M.count = function (def) { return on ? M.seats.length : def; };
  M.isMe = function (i) { return M.kind(i) === 'me'; };

  /** El motor registra: ready(a), apply(a) (al terminar llama a M.wait), bot(seat), auto(seat). */
  M.use = function (h) { M.h = h; };

  function clearTimer() { if (M.timer) { clearTimeout(M.timer); M.timer = null; } }

  M.commit = function (a) {
    if (!M.driver || M.over) return;
    var seq = Math.max(M.next, M.applied) + 1;
    M.next = seq;
    if (on) post({ type: 'mp:commit', seq: seq, action: a });
    M.recv({ seq: seq, action: a });
  };

  /** Jugada de este teléfono (botón, toque en el tablero…). */
  M.act = function (a) {
    if (M.over) return;
    if (M.driver) M.commit(a);
    else post({ type: 'mp:intent', action: a });
  };

  M.recv = function (m) {
    if (!m || typeof m.seq !== 'number' || m.seq <= M.applied) return;
    M.buf[m.seq] = m.action;
    pump();
  };

  function pump() {
    if (M.busy || !M.h) return;
    var a = M.buf[M.applied + 1];
    if (a === undefined) return;
    if (!M.h.ready(a)) return; // llegará su momento cuando el motor espere esta jugada
    delete M.buf[M.applied + 1];
    M.applied += 1;
    M.busy = true;
    clearTimer();
    try { M.h.apply(a); } catch (e) { M.busy = false; }
  }

  /** El motor espera la decisión del asiento `seat`. */
  M.wait = function (seat) {
    M.busy = false;
    M.waitingFor = seat;
    clearTimer();
    pump();
    if (M.busy || M.over || !M.driver) return;
    var k = M.kind(seat);
    if (k === 'bot') {
      M.timer = setTimeout(function () { if (!M.busy && M.waitingFor === seat) M.commit(M.h.bot(seat)); }, 650);
    } else if (k === 'remote' || (TEST && k === 'me')) {
      M.timer = setTimeout(function () { if (!M.busy && M.waitingFor === seat) M.commit(M.h.auto(seat)); }, TURN_MS);
    }
  };

  /** Fin de la partida: winner = índice de asiento o null (empate). */
  M.finish = function (winner) {
    if (M.over) return;
    M.over = true;
    clearTimer();
    var w = winner == null ? null : winner;
    post({ type: 'mp:result', winnerSeat: w, winnerId: on && w != null && M.seats[w] ? M.seats[w].id || null : null });
  };

  // Mensajes que llegan desde la app.
  window.MPReceive = function (m) {
    if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } }
    if (!m) return;
    if (m.kind === 'commit') M.recv({ seq: m.seq, action: m.action });
    else if (m.kind === 'intent' && M.driver && M.h) {
      // Solo se acepta la jugada del jugador al que le toca.
      var a = m.action;
      if (a && typeof a.p === 'number' && a.p === M.waitingFor && M.seats[a.p] && M.seats[a.p].id === m.from && !M.busy) M.commit(a);
    } else if (m.kind === 'driver') {
      // El conductor se desconectó: este teléfono toma el relevo.
      M.driver = !!m.value;
      if (M.driver && !M.busy && M.waitingFor >= 0) M.wait(M.waitingFor);
    }
  };
  window.addEventListener('message', function (e) { if (e.data && e.data.mp) window.MPReceive(e.data.mp); });

  window.MP = M;
})();
