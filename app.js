const $ = id => document.getElementById(id);
const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const grabar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
let token = leer('token', ''), clientes = leer('clientes', []), cola = leer('cola', []), editando = null, enviando = false;
let presupuestos = leer('presupuestos', []), config = leer('config', {}), trabajos = leer('trabajos', []), movimientos = leer('movimientos', []);

const aviso = t => $('aviso').textContent = t;
const ver = id => { ['ingreso', 'lista', 'ficha', 'presu', 'datos', 'agenda', 'trab', 'mov', 'deudas', 'numeros'].forEach(s => $(s).hidden = s !== id); if (id !== 'trab') $('plata').hidden = true; if (id !== 'ficha') $('propios').hidden = true; };

async function llamar(datos) {
  const r = await fetch(URL_API, { method: 'POST', body: JSON.stringify({ token, ...datos }) });
  return r.json();
}

function aplicar(c) {
  const lista = c.tabla ? movimientos : c.items ? presupuestos : c.origen ? trabajos : clientes;
  const i = lista.findIndex(x => x.id === c.id);
  if (i < 0) lista.push(c); else lista[i] = c;
}

function encolar(x) {
  aplicar(x); cola.push(x);
  grabar('clientes', clientes); grabar('presupuestos', presupuestos); grabar('trabajos', trabajos); grabar('movimientos', movimientos); grabar('cola', cola);
}

function dibujar() {
  const q = $('buscar').value.toLowerCase();
  const ul = $('clientes');
  ul.textContent = '';
  clientes.filter(c => (c.nombre + ' ' + c.telefono + ' ' + c.direccion).toLowerCase().includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    .forEach(c => {
      const li = document.createElement('li'), s = document.createElement('small');
      li.textContent = c.nombre;
      s.textContent = [c.telefono, c.direccion, cola.some(x => x.id === c.id) ? 'Pendiente de enviar' : ''].filter(Boolean).join(' · ');
      li.append(s);
      li.onclick = () => abrir(c);
      ul.append(li);
    });
}

function abrir(c) {
  editando = c;
  $('ficha').reset();
  for (const campo of $('ficha').querySelectorAll('[name]')) campo.value = c[campo.name] || '';
  aviso('');
  mostrarPresupuestos(c);
  ver('ficha');
}

function salirPorSesion(mensaje) {
  token = ''; grabar('token', token); ver('ingreso'); aviso(mensaje);
}

// Envía lo pendiente y después trae la lista actualizada.
let enCurso = Promise.resolve();
function sincronizar() { return enCurso = enCurso.then(enviar); }
async function enviar() {
  if (!token || enviando) return;
  enviando = true;
  try {
    let rechazo = '';
    while (cola.length) {
      const c = cola[0];
      const r = await llamar(c.tabla ? { accion: 'guardarMovimiento', movimiento: c } : c.items ? { accion: 'guardarPresupuesto', presupuesto: c } : c.origen ? { accion: 'guardarTrabajo', trabajo: c } : { accion: 'guardarCliente', cliente: c });
      if (!r.ok && r.codigo === 'SESION') return salirPorSesion(r.error);
      if (!r.ok && r.codigo !== 'DATOS') throw new Error(r.error);
      if (!r.ok) rechazo = 'No se guardó ' + (c.tabla ? 'el cobro o gasto' : c.items ? 'el presupuesto' : c.origen ? 'el trabajo' : c.nombre) + ': ' + r.error;
      cola.shift(); grabar('cola', cola);
    }
    const r = await llamar({ accion: 'datos' });
    if (r.codigo === 'SESION') return salirPorSesion(r.error);
    if (!r.ok) throw new Error(r.error);
    clientes = r.clientes; presupuestos = r.presupuestos; config = r.config; trabajos = r.trabajos || trabajos; movimientos = r.movimientos || movimientos;
    cola.forEach(aplicar);
    grabar('clientes', clientes); grabar('presupuestos', presupuestos); grabar('config', config); grabar('trabajos', trabajos); grabar('movimientos', movimientos);
    aviso(rechazo);
    dibujar();
  } catch {
    aviso(cola.length ? 'Sin conexión. Quedó guardado en el celular.' : 'Sin conexión. Ves los últimos datos.');
    dibujar();
  } finally {
    enviando = false;
  }
}

$('ingreso').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  aviso('Ingresando…');
  try {
    const r = await llamar({ accion: 'ingresar', usuario: f.get('usuario'), pin: f.get('pin') });
    if (!r.ok) return aviso(r.error);
    token = r.token; grabar('token', token);
    e.target.reset(); aviso(''); ver('lista'); dibujar(); sincronizar();
  } catch { aviso('No se pudo conectar. Revisá la señal y la dirección en config.js.'); }
};
$('ficha').onsubmit = e => {
  e.preventDefault();
  const c = { id: editando.id || crypto.randomUUID(), ...Object.fromEntries(new FormData(e.target)) };
  c.nombre = c.nombre.trim();
  if (!c.nombre) return aviso('Falta el nombre.');
  const tel = c.telefono.replace(/\D/g, '');
  const rep = clientes.find(x => tel && x.id !== c.id && x.telefono.replace(/\D/g, '') === tel);
  if (rep) return aviso('Ese teléfono ya está cargado en ' + rep.nombre + '.');
  encolar(c);
  aviso(''); ver('lista'); dibujar(); sincronizar();
};
$('nuevo').onclick = () => abrir({});
$('volver').onclick = () => { aviso(''); ver('lista'); };
$('buscar').oninput = dibujar;
$('probar').onclick = async () => {
  try { const r = await (await fetch(URL_API)).json(); aviso('Conexión bien. Servidor versión ' + r.version); }
  catch { aviso('No hay conexión con el servidor.'); }
};
window.addEventListener('online', sincronizar);
$('version').textContent = '1.2';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (token) { ver('lista'); dibujar(); sincronizar(); } else ver('ingreso');
