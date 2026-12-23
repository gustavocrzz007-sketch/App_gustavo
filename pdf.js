// PDF propio con los anchos de letra incluidos: el texto nunca depende del celular.
const ANCHOS = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);

function crearPDF(p, c, cfg) {
  const limpiar = t => String(t ?? '').replace(/\s+/g, ' ').replace(/[^\x20-\x7e\xa0-\xff]/g, '');
  // En negrita las letras son algo más anchas: se suma un 10 % de margen.
  const ancho = (t, s, b) => [...t].reduce((n, l) => n + (ANCHOS[l.normalize('NFD').charCodeAt(0) - 32] || 600), 0) * s / 1000 * (b ? 1.1 : 1);
  const paginas = [[]];
  let y = 800;
  const lugar = alto => { if (y - alto < 50) { paginas.push([]); y = 800; } };
  const poner = (t, x, s, b) => paginas.at(-1).push(`BT /F${b ? 2 : 1} ${s} Tf ${x.toFixed(1)} ${y} Td (${t.replace(/[\\()]/g, '\\$&')}) Tj ET`);
  const partir = (t, max, s, b) => {
    const filas = [''];
    limpiar(t).split(' ').forEach(palabra => {
      let f = filas.at(-1), junto = f ? f + ' ' + palabra : palabra;
      if (ancho(junto, s, b) <= max) return filas[filas.length - 1] = junto;
      if (f) filas.push('');
      for (const l of palabra) {
        if (ancho(filas.at(-1) + l, s, b) > max) filas.push('');
        filas[filas.length - 1] += l;
      }
    });
    return filas;
  };
  const texto = (t, s = 11, b = false) => partir(t, 495, s, b).forEach(f => { lugar(s + 5); poner(f, 50, s, b); y -= s + 5; });
  const linea = () => { paginas.at(-1).push(`50 ${y + 6} m 545 ${y + 6} l S`); y -= 12; };

  texto(cfg.nombre_profesional, 18, true);
  if (cfg.telefono) texto('Tel. ' + cfg.telefono);
  if (cfg.cuit) texto('CUIT ' + cfg.cuit);
  const claves = { Gas: 'gas', Electricidad: 'electricidad', 'Refrigeración': 'refrigeracion', 'Cartelería': 'carteleria' };
  const rubros = [...new Set(p.items.map(i => i.rubro))];
  rubros.forEach(r => { if (cfg['matricula_' + claves[r]]) texto(`Matrícula ${r}: ${cfg['matricula_' + claves[r]]}`); });
  y -= 8; linea();
  texto(`PRESUPUESTO N° ${p.numero}`, 14, true);
  texto(`Fecha: ${fechaAR(p.fecha)} · Válido por ${p.vigencia_dias} días`);
  texto('Cliente: ' + c.nombre);
  if (c.telefono) texto('Teléfono: ' + c.telefono);
  if (p.direccion_trabajo) texto('Dirección del trabajo: ' + p.direccion_trabajo);
  y -= 8; linea();
  rubros.forEach(r => {
    lugar(50); texto(r, 12, true);
    p.items.filter(i => i.rubro === r).forEach(i => {
      const filas = partir(`${i.descripcion} (${String(i.cantidad).replace('.', ',')} x ${pesos(i.precio_unitario)})`, 350, 11);
      const importe = limpiar(pesos(i.cantidad * i.precio_unitario));
      filas.forEach((f, n) => { lugar(16); poner(f, 50, 11); if (!n) poner(importe, 545 - ancho(importe, 11), 11); y -= 16; });
    });
    y -= 6;
  });
  linea();
  texto('TOTAL: ' + pesos(total(p)), 14, true);
  if (p.sena > 0) texto('Seña para comenzar: ' + pesos(p.sena));
  if (cfg.forma_pago) texto('Forma de pago: ' + cfg.forma_pago);
  if (cfg.aclaraciones) { y -= 6; texto(cfg.aclaraciones, 11, true); }
  lugar(90); y -= 40;
  texto('Acepto el presupuesto', 11, true); y -= 20;
  texto('Firma: ______________________   Aclaración: ______________________');

  const obj = ['<</Type/Catalog/Pages 2 0 R>>', '',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'];
  const hijos = paginas.map(pg => {
    const s = pg.join('\n'), n = obj.length + 1;
    obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${n + 1} 0 R>>`,
      `<</Length ${s.length}>>\nstream\n${s}\nendstream`);
    return n + ' 0 R';
  });
  obj[1] = `<</Type/Pages/Kids[${hijos.join(' ')}]/Count ${hijos.length}>>`;
  let out = '%PDF-1.4\n';
  const pos = obj.map((o, i) => { const en = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return en; });
  const xref = out.length;
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + pos.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(out, l => l.charCodeAt(0) & 255);
}
