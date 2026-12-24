let tActual = null, desdeAgenda = false;
const hoyAR = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const nombreDe = id => clientes.find(c => c.id === id)?.nombre || '';

function fin(t) { // último día que ocupa
  const d = new Date(t.fecha_programada + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + Math.ceil(t.dias || 1) - 1);
  return d.toISOString().slice(0, 10);
}

function renglon(ul, t, conNombre) {
  const li = document.createElement('li'), s = document.createElement('small');
  li.textContent = (t.fecha_programada ? fechaAR(t.fecha_programada) : 'Sin fecha') + (conNombre ? ' · ' + nombreDe(t.cliente_id) : '');
  s.textContent = [t.estado, pesos(t.importe_acordado), t.descripcion, cola.some(x => x.id === t.id) ? 'Sin enviar' : ''].filter(Boolean).join(' · ');
  li.append(s);
  li.onclick = () => { desdeAgenda = conNombre; abrirTrabajo(t); };
  ul.append(li);
}

function mostrarTrabajos(c) {
  $('trabajosc').textContent = '';
  trabajos.filter(t => t.cliente_id === c.id).forEach(t => renglon($('trabajosc'), t, false));
}

function avisarCruce() {
  const f = $('trab').elements;
  const t = { fecha_programada: f.fecha_programada.value, dias: Number(f.dias.value) };
  const activo = x => !['Finalizado', 'Cancelado'].includes(x.estado);
  const cruces = !t.fecha_programada || !activo({ estado: f.estado.value }) ? [] : trabajos.filter(x =>
    x.id !== tActual.id && x.fecha_programada && activo(x) && x.fecha_programada <= fin(t) && fin(x) >= t.fecha_programada);
  $('pisa').textContent = cruces.length ? '⚠ Se pisa con: ' + cruces.map(x => nombreDe(x.cliente_id) + ' (' + fechaAR(x.fecha_programada) + ')').join(', ') : '';
}

function abrirTrabajo(t) {
  tActual = t;
  $('trab').reset();
  for (const e of $('trab').querySelectorAll('[name]')) e.value = t[e.name] ?? '';
  $('campoRubro').hidden = !!t.presupuesto_id;
  if (!t.rubro) $('trab').elements.rubro.value = 'Gas';
  $('titulot').textContent = nombreDe(t.cliente_id) + ' · ' + t.origen;
  aviso(''); ver('trab'); avisarCruce(); mostrarPlata(t);
}

function trabajoNuevo(datos) {
  abrirTrabajo({ id: crypto.randomUUID(), presupuesto_id: '', origen: 'Sin presupuesto', descripcion: '', fecha_programada: '',
    dias: 1, fecha_fin: '', importe_acordado: '', estado: 'Pendiente de programar', ...datos });
}

let mesVisto = hoyAR().slice(0, 7), diaVisto = '';
const CLASES = { Programado: 'prog', 'En ejecución': 'ejec', Finalizado: 'fin' };
const ocupa = (t, dia) => t.fecha_programada && t.estado !== 'Cancelado' && t.fecha_programada <= dia && fin(t) >= dia;

function dibujarAgenda() {
  const [anio, mes] = mesVisto.split('-').map(Number);
  const primero = new Date(Date.UTC(anio, mes - 1, 1)), largo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  $('mesagenda').textContent = primero.toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const caja = $('calendario');
  caja.textContent = '';
  const celda = (texto, clase) => { const e = document.createElement('div'); e.textContent = texto; e.className = clase; caja.append(e); return e; };
  ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].forEach(d => celda(d, 'nombre'));
  for (let i = 0; i < (primero.getUTCDay() + 6) % 7; i++) celda('', 'vacio');
  const delMes = new Set();
  for (let n = 1; n <= largo; n++) {
    const dia = mesVisto + '-' + String(n).padStart(2, '0');
    const suyos = trabajos.filter(t => ocupa(t, dia));
    suyos.forEach(t => delMes.add(t));
    const e = celda(n, 'dia' + (dia === hoyAR() ? ' hoy' : '') + (dia === diaVisto ? ' elegido' : ''));
    suyos.slice(0, 3).forEach(t => { const m = document.createElement('i'); m.className = CLASES[t.estado] || 'prog'; e.append(m); });
    e.onclick = () => { diaVisto = diaVisto === dia ? '' : dia; dibujarAgenda(); };
  }
  const cuantos = estado => trabajos.filter(t => t.estado === estado).length;
  $('estadoagenda').textContent = `En ejecución: ${cuantos('En ejecución')} · Programados: ${cuantos('Programado')}`;
  const ul = $('listaagenda');
  ul.textContent = '';
  const lista = diaVisto ? trabajos.filter(t => ocupa(t, diaVisto)) : [...delMes];
  $('tituloagenda').textContent = diaVisto ? 'Trabajos del ' + fechaAR(diaVisto) : 'Trabajos del mes';
  lista.sort((a, b) => a.fecha_programada.localeCompare(b.fecha_programada)).forEach(t => renglon(ul, t, true));
  if (!lista.length) ul.textContent = 'No hay nada agendado.';
  const sinFecha = trabajos.filter(t => !t.fecha_programada && !['Finalizado', 'Cancelado'].includes(t.estado));
  if (sinFecha.length && !diaVisto) {
    const titulo = document.createElement('h3');
    titulo.textContent = 'Sin fecha todavía';
    ul.append(titulo);
    sinFecha.forEach(t => renglon(ul, t, true));
  }
}

function abrirAgenda() { aviso(''); ver('agenda'); dibujarAgenda(); }

function moverMes(paso) {
  const [anio, mes] = mesVisto.split('-').map(Number);
  mesVisto = new Date(Date.UTC(anio, mes - 1 + paso, 1)).toISOString().slice(0, 7);
  diaVisto = '';
  dibujarAgenda();
}
$('antes').onclick = () => moverMes(-1);
$('despues').onclick = () => moverMes(1);

function volverDeTrabajo() {
  if (desdeAgenda) abrirAgenda(); else abrir(clientes.find(c => c.id === tActual.cliente_id));
}

$('veragenda').onclick = abrirAgenda;
$('volvera').onclick = () => ver('lista');
$('volvert').onclick = volverDeTrabajo;
$('nuevot').onclick = () => { desdeAgenda = false; trabajoNuevo({ cliente_id: editando.id, direccion: editando.direccion }); };
$('atrabajo').onclick = () => {
  if (!$('presu').reportValidity()) return;
  const p = guardarP();
  if (!p) return;
  p.estado = 'Aprobado'; encolar(p); sincronizar();
  desdeAgenda = false;
  const ya = trabajos.find(t => t.presupuesto_id === p.id);
  if (ya) return abrirTrabajo(ya);
  trabajoNuevo({ cliente_id: p.cliente_id, presupuesto_id: p.id, origen: 'Con presupuesto', direccion: p.direccion_trabajo,
    descripcion: p.items.map(i => i.descripcion || i.tipo).join(', '), importe_acordado: total(p) });
  aviso('Presupuesto aprobado. Completá la fecha y tocá Guardar trabajo.');
};
$('trab').oninput = avisarCruce;
$('trab').onsubmit = e => {
  e.preventDefault();
  const t = { ...tActual, ...Object.fromEntries(new FormData(e.target)) };
  t.dias = Number(t.dias); t.km = Number(t.km); t.importe_acordado = Number(t.importe_acordado);
  if (t.fecha_programada && t.estado === 'Pendiente de programar') t.estado = 'Programado';
  if (t.estado === 'Finalizado' && !t.fecha_fin) t.fecha_fin = hoyAR();
  encolar(t); volverDeTrabajo(); sincronizar();
};
