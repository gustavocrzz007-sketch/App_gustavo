let mActual = null, volverA = null;
const sumar = l => l.reduce((s, m) => s + m.importe, 0);
const movsDe = (id, tabla) => movimientos.filter(m => m.trabajo_id === id && m.tabla === tabla && !m.anulado);
const saldoDe = t => t.estado === 'Cancelado' ? 0 : t.importe_acordado - sumar(movsDe(t.id, 'Cobros'));

function renglonMov(ul, m, volver) {
  const li = document.createElement('li'), s = document.createElement('small');
  li.textContent = (m.tabla === 'Cobros' ? 'Cobro ' : 'Gasto ') + pesos(m.importe) + ' · ' + fechaAR(m.fecha);
  s.textContent = (m.tabla === 'Cobros' ? [m.medio, m.es_sena === 'Sí' ? 'Seña' : '', m.nota]
    : [m.categoria, m.descripcion, m.pagado === 'No' ? 'SIN PAGAR' : '']).filter(Boolean).join(' · ');
  li.append(s);
  li.onclick = () => abrirMov(m, volver);
  ul.append(li);
}

function mostrarPlata(t) {
  $('plata').hidden = !trabajos.some(x => x.id === t.id);
  const cobros = movsDe(t.id, 'Cobros'), costos = movsDe(t.id, 'Costos');
  const vehiculo = (t.km || 0) * Number(config.costo_km || 0);
  const base = t.importe_acordado, gastos = sumar(costos), ganancia = base - gastos - vehiculo;
  const pct = n => base > 0 && gastos + vehiculo > 0 ? (n / base * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' %' : '';
  const filas = [['Concepto', 'Importe', '%'], ['Presupuestado', pesos(base), ''], ['Gastos', pesos(gastos), pct(gastos)],
    ...(vehiculo ? [['Vehículo (km)', pesos(vehiculo), pct(vehiculo)]] : []),
    ['Ganancia (margen)', pesos(ganancia), pct(ganancia)]];
  $('saldo').textContent = '';
  filas.forEach(f => {
    const tr = $('saldo').insertRow();
    f.forEach(v => tr.insertCell().textContent = v);
  });
  $('saldo').classList.toggle('perdida', ganancia < 0);
  $('cobrado').textContent = '';
  [['Cobrado', sumar(cobros)], ['Pendiente de cobro', saldoDe(t)]].forEach(([nombre, valor]) => {
    const tr = $('cobrado').insertRow();
    tr.insertCell().textContent = nombre;
    tr.insertCell().textContent = pesos(valor);
  });
  $('movs').textContent = '';
  [...cobros, ...costos].forEach(m => renglonMov($('movs'), m, () => abrirTrabajo(trabajos.find(x => x.id === t.id))));
}

function abrirMov(m, volver) {
  mActual = m; volverA = volver;
  const esCobro = m.tabla === 'Cobros', f = $('mov');
  f.reset();
  const categorias = m.trabajo_id ? ['Materiales', 'Repuestos', 'Gas refrigerante', 'Vinilos o chapas', 'Subcontrato', 'Ayudante', 'Viáticos', 'Otro']
    : ['Combustible', 'Mantenimiento del vehículo', 'Seguro del vehículo', 'Patente', 'Cochera', 'Herramientas', 'Seguros', 'Impuestos', 'Publicidad', 'Celular', 'Otro'];
  $('categoria').textContent = '';
  categorias.forEach(c => $('categoria').add(new Option(c)));
  for (const e of f.querySelectorAll('[name]')) if (m[e.name] !== undefined) e.value = m[e.name];
  f.querySelector('.cobro').hidden = !esCobro;
  f.querySelector('.costo').hidden = esCobro;
  $('anular').hidden = !movimientos.some(x => x.id === m.id);
  $('titulom').textContent = esCobro ? 'Cobro' : m.trabajo_id ? 'Gasto del trabajo' : 'Gasto general';
  aviso(''); ver('mov');
}

const nuevoMov = (tabla, trabajo_id, volver) => abrirMov({ id: crypto.randomUUID(), tabla, trabajo_id, fecha: hoyAR() }, volver);

function abrirDeudas() {
  const ul = $('listadeudas'), deben = trabajos.filter(t => saldoDe(t) > 0);
  ul.textContent = ''; $('generales').textContent = '';
  deben.sort((a, b) => (a.fecha_fin || '9').localeCompare(b.fecha_fin || '9')).forEach(t => {
    const li = document.createElement('li'), s = document.createElement('small');
    li.textContent = nombreDe(t.cliente_id) + ' · ' + pesos(saldoDe(t));
    const dias = t.fecha_fin ? Math.max(0, Math.round((new Date(hoyAR()) - new Date(t.fecha_fin)) / 86400000)) : null;
    s.textContent = (dias === null ? 'Todavía sin terminar' : 'Terminado hace ' + dias + ' días') + (t.descripcion ? ' · ' + t.descripcion : '');
    li.append(s);
    li.onclick = () => { desdeAgenda = false; abrirTrabajo(t); };
    ul.append(li);
  });
  const terminado = sumar(deben.filter(t => t.estado === 'Finalizado').map(t => ({ importe: saldoDe(t) })));
  $('totaldeuda').textContent = 'Te deben por trabajos terminados: ' + pesos(terminado);
  movsDe('', 'Costos').sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 30).forEach(m => renglonMov($('generales'), m, abrirDeudas));
  aviso(''); ver('deudas');
}

const trabajoActual = () => trabajos.find(x => x.id === tActual.id);
$('cobro').onclick = () => nuevoMov('Cobros', tActual.id, () => abrirTrabajo(trabajoActual()));
$('costo').onclick = () => nuevoMov('Costos', tActual.id, () => abrirTrabajo(trabajoActual()));
$('gasto').onclick = () => nuevoMov('Costos', '', () => ver('lista'));
$('vercobrar').onclick = abrirDeudas;
$('volverde').onclick = () => ver('lista');
$('volverm').onclick = () => volverA();
function guardarMov(extra) {
  const datos = Object.fromEntries(new FormData($('mov')));
  const m = { ...mActual, ...datos, importe: Number(datos.importe), ...extra };
  encolar(m); volverA(); sincronizar();
}
$('mov').onsubmit = e => { e.preventDefault(); guardarMov(); };
$('anular').onclick = () => { if (confirm('¿Anular este registro?')) guardarMov({ anulado: true }); };
