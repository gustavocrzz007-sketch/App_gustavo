let pActual = null;
const pesos = n => '$ ' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const total = p => p.items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0);
const fechaAR = f => f.split('-').reverse().join('/');

function mostrarPresupuestos(c) {
  mostrarTrabajos(c);
  $('propios').hidden = !c.id;
  const ul = $('presupuestos');
  ul.textContent = '';
  presupuestos.filter(p => p.cliente_id === c.id).forEach(p => {
    const li = document.createElement('li');
    li.textContent = `N° ${p.numero}${cola.some(x => x.id === p.id) ? ' (sin enviar)' : ''} · ${fechaAR(p.fecha)} · ${pesos(total(p))} · ${p.estado}`;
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
  campo(d, 'Descripción (opcional)', 'descripcion', i.descripcion);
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
  if (!p.items.length || p.items.some(i => !(i.cantidad > 0))) { aviso('Cada ítem necesita una cantidad mayor que cero.'); return; }
  // El número se pone en el celular para poder compartir sin esperar.
  if (!p.numero) p.numero = presupuestos.reduce((m, x) => Math.max(m, Number(x.numero) || 0), 0) + 1;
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
$('presu').onsubmit = async e => {
  e.preventDefault();
  if (!guardarP()) return;
  aviso('Guardando…');
  await sincronizar();
  if (!cola.length && !$('aviso').textContent) aviso('Guardado.');
};

// Un solo toque: primero se abre el menú de compartir (el celular lo exige así) y se guarda por detrás.
$('compartir').onclick = () => {
  if (!$('presu').reportValidity()) return;
  const p = guardarP();
  if (!p) return;
  const c = clientes.find(x => x.id === p.cliente_id);
  const archivo = new File([crearPDF(p, c, config)], 'Presupuesto_' + c.nombre.replace(/[\\/:*?"<>|]/g, '') + '.pdf', { type: 'application/pdf' });
  $('titulop').textContent = 'Presupuesto N° ' + p.numero + ' · ' + c.nombre;
  aviso('');
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    navigator.share({ files: [archivo] }).catch(e => { if (e.name !== 'AbortError') aviso('No se pudo abrir el menú para compartir. Tocá de nuevo.'); });
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(archivo); a.download = archivo.name; a.click();
    aviso('Este equipo no permite compartir: se descargó el PDF.');
  }
  sincronizar();
};
$('volverp').onclick = () => { aviso(''); abrir(clientes.find(c => c.id === pActual.cliente_id)); };

const DATOS = { nombre_profesional: 'Nombre', telefono: 'Teléfono', cuit: 'CUIT', matricula_gas: 'Matrícula gas',
  matricula_electricidad: 'Matrícula electricidad', matricula_refrigeracion: 'Matrícula refrigeración', matricula_carteleria: 'Matrícula cartelería',
  forma_pago: 'Forma de pago', aclaraciones: 'Aclaraciones', vigencia_dias: 'Validez (días)', valor_hora: 'Valor de tu hora $ (no sale en el PDF)',
  margen_objetivo_pct: 'Margen % (no sale en el PDF)', costo_km: 'Costo del vehículo por km $ (no sale en el PDF)' };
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
