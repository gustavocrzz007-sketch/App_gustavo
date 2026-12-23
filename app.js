const $ = id => document.getElementById(id);
const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const grabar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
let token = leer('token', ''), clientes = leer('clientes', []), cola = leer('cola', []), editando = null, enviando = false;

const aviso = t => $('aviso').textContent = t;
const ver = id => ['ingreso', 'lista', 'ficha'].forEach(s => $(s).hidden = s !== id);

async function llamar(datos) {
  const r = await fetch(URL_API, { method: 'POST', body: JSON.stringify({ token, ...datos }) });
  return r.json();
}

function aplicar(c) {
  const i = clientes.findIndex(x => x.id === c.id);
  if (i < 0) clientes.push(c); else clientes[i] = c;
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
  ver('ficha');
}

function salirPorSesion(mensaje) {
  token = ''; grabar('token', token); ver('ingreso'); aviso(mensaje);
}

// Envía lo pendiente y después trae la lista actualizada.
async function sincronizar() {
  if (!token || enviando) return;
  enviando = true;
  try {
    let rechazo = '';
    while (cola.length) {
      const c = cola[0];
      const r = await llamar({ accion: 'guardarCliente', cliente: c });
      if (!r.ok && r.codigo === 'SESION') return salirPorSesion(r.error);
      if (!r.ok && r.codigo !== 'DATOS') throw new Error(r.error);
      if (!r.ok) rechazo = 'No se guardó "' + c.nombre + '": ' + r.error;
      cola.shift(); grabar('cola', cola);
    }
    const r = await llamar({ accion: 'clientes' });
    if (r.codigo === 'SESION') return salirPorSesion(r.error);
    if (!r.ok) throw new Error(r.error);
    clientes = r.clientes;
    cola.forEach(aplicar);
    grabar('clientes', clientes);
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
  aplicar(c); cola.push(c);
  grabar('clientes', clientes); grabar('cola', cola);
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
$('version').textContent = VERSION;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (token) { ver('lista'); dibujar(); sincronizar(); } else ver('ingreso');
