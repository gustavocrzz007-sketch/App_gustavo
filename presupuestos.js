let pActual = null, archivo = null;
const TEXTO_WA = 'Compartir presupuesto por WhatsApp';
const pesos = n => '$ ' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const total = p => p.items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0);
const fechaAR = f => f.split('-').reverse().join('/');

function mostrarPresupuestos(c) {
  $('propios').hidden = !c.id;
  const ul = $('presupuestos');
  ul.textContent = '';
  presupuestos.filter(p => p.cliente_id === c.id).forEach(p => {
    const li = document.createElement('li');
    li.textContent = `${p.numero ? 'N° ' + p.numero : 'Pendiente de enviar'} · ${fechaAR(p.fecha)} · ${pesos(total(p))} · ${p.estado}`;
    li.onclick = () => abrirPresupuesto(p);
    ul.append(li);
  });
}

function campo(caja, texto, nombre, valor, opciones) {
  const l = document.createElement('label'), e = document.createElement(opciones ? 'select' : 'input');
  (opciones || []).forEach(o => e.add(new Option(o)));
  e.name = nombre;
  if (['cantidad', 'costo_unitario', 'precio_unitario'].includes(nombre)) { e.type = 'number'; e.min = 0; e.step = 'any'; }
  e.value = valor ?? '';
  l.append(texto, e); caja.append(l);
}

function agregarItem(i = { rubro: 'Gas', tipo: 'Mano de obra', cantidad: 1 }) {
  const d = document.createElement('div');
  d.className = 'item';
  campo(d, 'Rubro', 'rubro', i.rubro, ['Gas', 'Electricidad', 'Refrigeración', 'Cartelería']);
  campo(d, 'Tipo', 'tipo', i.tipo, ['Mano de obra', 'Material', 'Traslado', 'Otro']);
  campo(d, 'Descripción', 'descripcion', i.descripcion);
  campo(d, 'Cantidad', 'cantidad', i.cantidad);
  campo(d, 'Lo que te cuesta a vos, por unidad $', 'costo_unitario', i.costo_unitario);
  campo(d, 'Precio al cliente, por unidad $', 'precio_unitario', i.precio_unitario);
  const q = document.createElement('button');
  q.type = 'button'; q.className = 'link'; q.textContent = 'Quitar ítem';
  q.onclick = () => { d.remove(); calcular(); };
  d.append(q); $('items').append(d);
}

function leerFormulario() {
  const f = $('presu').elements;
  const items = [...document.querySelectorAll('.item')].map(d => {
    const o = {};
    d.querySelectorAll('[name]').forEach(e => o[e.name] = e.type === 'number' ? Number(e.value) : e.value.trim());
    return o;
  });
  return { ...pActual, fecha: f.fecha.value, vigencia_dias: Number(f.vigencia_dias.value), direccion_trabajo: f.direccion_trabajo.value,
    sena: Number(f.sena.value), estado: f.estado.value, items };
}

function calcular() {
  archivo = null; $('compartir').textContent = TEXTO_WA;
  const p = leerFormulario();
  const horas = Number($('horas').value), valor = Number(config.valor_hora || 0), m = Number(config.margen_objetivo_pct || 30);
  const costo = p.items.reduce((s, i) => s + i.cantidad * i.costo_unitario, 0) + horas * valor;
  let t = 'TOTAL (' + p.items.length + (p.items.length === 1 ? ' ítem): ' : ' ítems): ') + pesos(total(p));
  const sinPrecio = p.items.filter(i => !i.precio_unitario).length;
  if (sinPrecio) t += ' · Ojo: ' + sinPrecio + ' sin "Precio al cliente", no suman';
  if (costo && m < 100) t += ' · Precio sugerido: ' + pesos(Math.ceil(costo / (1 - m / 100)));
  if (horas && !valor) t += ' · Cargá tu valor hora en Mis datos';
  $('resumen').textContent = t;
}

function abrirPresupuesto(p) {
  pActual = p;
  $('presu').reset(); $('items').textContent = '';
  const f = $('presu').elements;
  ['fecha', 'vigencia_dias', 'direccion_trabajo', 'sena', 'estado'].forEach(k => f[k].value = p[k] ?? '');
  p.items.forEach(agregarItem);
  if (!p.items.length) agregarItem();
  $('titulop').textContent = (p.numero ? 'Presupuesto N° ' + p.numero : 'Presupuesto nuevo') + ' · ' + clientes.find(c => c.id === p.cliente_id).nombre;
  calcular(); aviso(''); ver('presu'); $('propios').hidden = true;
}

function guardarP() {
  const p = leerFormulario();
  if (!p.items.length || p.items.some(i => !i.descripcion || !(i.cantidad > 0))) { aviso('Cada ítem necesita descripción y cantidad.'); return; }
  pActual = p; encolar(p);
  return p;
}

$('nuevop').onclick = () => {
  if (!editando.id) return;
  const hoy = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  abrirPresupuesto({ id: crypto.randomUUID(), cliente_id: editando.id, fecha: hoy, vigencia_dias: config.vigencia_dias || 30,
    direccion_trabajo: editando.direccion, sena: 0, estado: 'Borrador', items: [] });
};
$('mas').onclick = () => { agregarItem(); calcular(); };
$('presu').oninput = calcular;
// Guarda y devuelve el presupuesto ya numerado por la planilla.
async function guardarYEsperar() {
  if (!$('presu').reportValidity()) return;
  const p = guardarP();
  if (!p) return;
  aviso('Guardando… puede tardar unos segundos.');
  await sincronizar();
  const g = presupuestos.find(x => x.id === p.id);
  if (g && g.numero && !cola.some(x => x.id === p.id)) { pActual = g; return g; }
  if (!$('aviso').textContent) aviso('Todavía no se guardó en la planilla. Probá de nuevo con señal.');
}

function ocupado(si) { $('presu').querySelectorAll('button').forEach(b => b.disabled = si); }

$('presu').onsubmit = async e => {
  e.preventDefault();
  ocupado(true);
  const g = await guardarYEsperar();
  ocupado(false);
  if (g) { abrirPresupuesto(g); aviso('Guardado.'); }
};

async function compartir() {
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); aviso(''); }
    catch (e) {
      if (e.name === 'AbortError') return aviso('');
      $('compartir').textContent = 'Tocá de nuevo para abrir WhatsApp';
      aviso('El PDF está listo. Tocá el botón verde otra vez.');
    }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(archivo); a.download = archivo.name; a.click();
    aviso('Este equipo no permite compartir: se descargó el PDF.');
  }
}

$('compartir').onclick = async () => {
  if (archivo) return compartir();
  ocupado(true);
  const g = await guardarYEsperar();
  ocupado(false);
  if (!g) return;
  $('titulop').textContent = 'Presupuesto N° ' + g.numero;
  const c = clientes.find(x => x.id === g.cliente_id);
  archivo = new File([crearPDF(g, c, config)], 'Presupuesto_' + c.nombre.replace(/[\\/:*?"<>|]/g, '') + '.pdf', { type: 'application/pdf' });
  await compartir();
};
$('volverp').onclick = () => { aviso(''); abrir(clientes.find(c => c.id === pActual.cliente_id)); };

const DATOS = { nombre_profesional: 'Nombre', telefono: 'Teléfono', cuit: 'CUIT', matricula_gas: 'Matrícula gas',
  matricula_electricidad: 'Matrícula electricidad', matricula_refrigeracion: 'Matrícula refrigeración', matricula_carteleria: 'Matrícula cartelería',
  forma_pago: 'Forma de pago', aclaraciones: 'Aclaraciones', vigencia_dias: 'Validez (días)', valor_hora: 'Valor de tu hora $ (no sale en el PDF)',
  margen_objetivo_pct: 'Margen % (no sale en el PDF)' };
$('misdatos').onclick = () => {
  if (!config.nombre_profesional) return aviso('Esperá que carguen los datos y probá de nuevo.');
  $('camposdatos').textContent = '';
  Object.entries(DATOS).forEach(([k, t]) => campo($('camposdatos'), t, k, config[k]));
  aviso(''); ver('datos');
};
$('datos').onsubmit = async e => {
  e.preventDefault();
  aviso('Guardando…');
  const nueva = Object.fromEntries(new FormData(e.target));
  try {
    const r = await llamar({ accion: 'guardarConfig', config: nueva });
    if (!r.ok) return aviso(r.error);
    config = { ...config, ...nueva }; grabar('config', config);
    ver('lista'); aviso('Datos guardados.');
  } catch { aviso('Para cambiar tus datos necesitás señal.'); }
};
$('volverd').onclick = () => { aviso(''); ver('lista'); };
