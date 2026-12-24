const enMes = (fecha, mes) => !mes || String(fecha || '').startsWith(mes);

// Reparte un trabajo entre servicios según los importes de su presupuesto.
function partes(t) {
  const p = presupuestos.find(x => x.id === t.presupuesto_id);
  const suma = p ? total(p) : 0;
  if (!suma) return [[t.rubro || 'Sin servicio', 1]];
  return p.items.map(i => [i.rubro, i.cantidad * i.precio_unitario / suma]);
}

function tabla(id, filas) {
  $(id).textContent = '';
  filas.forEach(f => {
    const tr = $(id).insertRow();
    f.forEach(v => tr.insertCell().textContent = v);
  });
}

function calcularNumeros() {
  const mes = $('mes').value;
  const de = tipo => movimientos.filter(m => m.tabla === tipo && !m.anulado && enMes(m.fecha, mes));
  const hechos = trabajos.filter(t => t.estado === 'Finalizado' && enMes(t.fecha_fin, mes));
  const ingresos = hechos.reduce((s, t) => s + t.importe_acordado, 0);
  const directos = hechos.reduce((s, t) => s + sumar(movsDe(t.id, 'Costos')), 0);
  const generales = sumar(de('Costos').filter(m => !m.trabajo_id));
  tabla('resumenn', [
    ['Plata cobrada', pesos(sumar(de('Cobros')))],
    ['Trabajos terminados (' + hechos.length + ')', pesos(ingresos)],
    ['Gastos de esos trabajos', pesos(directos)],
    ['Gastos generales y vehículo', pesos(generales)],
    ['Ganancia', pesos(ingresos - directos - generales)],
    ['Pendiente de cobro (hoy)', pesos(trabajos.reduce((s, t) => s + Math.max(0, saldoDe(t)), 0))]
  ]);

  const servicios = {};
  hechos.forEach(t => {
    const gasto = sumar(movsDe(t.id, 'Costos')) + (t.km || 0) * Number(config.costo_km || 0);
    partes(t).forEach(([rubro, parte]) => {
      const s = servicios[rubro] ||= { ingreso: 0, ganancia: 0 };
      s.ingreso += t.importe_acordado * parte;
      s.ganancia += (t.importe_acordado - gasto) * parte;
    });
  });
  const orden = Object.entries(servicios).sort((a, b) => b[1].ganancia - a[1].ganancia);
  tabla('ranking', orden.length ? [['Servicio', 'Facturado', 'Ganancia', 'Margen'], ...orden.map(([nombre, s]) =>
    [nombre, pesos(Math.round(s.ingreso)), pesos(Math.round(s.ganancia)), s.ingreso ? Math.round(s.ganancia / s.ingreso * 100) + ' %' : ''])] : []);
  $('mejor').textContent = orden.length ? 'El que más te rindió: ' + orden[0][0] : 'No hay trabajos terminados en este período.';
  $('notan').textContent = 'El ranking y la ganancia cuentan solo trabajos en estado Finalizado, según su fecha de finalización.';
}

function abrirNumeros() {
  const actual = hoyAR().slice(0, 7);
  const meses = new Set([actual, ...movimientos.map(m => m.fecha.slice(0, 7)), ...trabajos.map(t => (t.fecha_fin || '').slice(0, 7))].filter(Boolean));
  $('mes').textContent = '';
  [...meses].sort().reverse().forEach(m => $('mes').add(new Option(m.split('-').reverse().join('/'), m)));
  $('mes').add(new Option('Todos los meses', ''));
  $('mes').value = actual;
  aviso(''); ver('numeros'); calcularNumeros();
}

$('vernumeros').onclick = abrirNumeros;
$('mes').onchange = calcularNumeros;
$('volvern').onclick = () => ver('lista');
