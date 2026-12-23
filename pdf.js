// PDF propio con los anchos de letra incluidos: el texto nunca depende del celular.
const ANCHOS = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);

function crearPDF(p, c, cfg) {
  const limpiar = t => String(t ?? '').replace(/\s+/g, ' ').replace(/[^\x20-\x7e\xa0-\xff]/g, '');
  // En negrita las letras son algo más anchas: se suma un 10 % de margen.
  const ancho = (t, s, b) => [...t].reduce((n, l) => n + (ANCHOS[l.normalize('NFD').charCodeAt(0) - 32] || 600), 0) * s / 1000 * (b ? 1.1 : 1);
  const AZUL = '0.122 0.306 0.475', SUAVE = '0.89 0.925 0.96', NEGRO = '0.11 0.14 0.19', GRIS = '0.4 0.43 0.47', BLANCO = '1 1 1';
  const paginas = [[]];
  let y = 690;
  const caja = (x, yy, w, h, color) => paginas.at(-1).push(`${color} rg ${x} ${yy} ${w} ${h} re f`);
  const poner = (t, x, yy, s, b, color = NEGRO) => { t = limpiar(t); paginas.at(-1).push(`BT ${color} rg /F${b ? 2 : 1} ${s} Tf ${x.toFixed(1)} ${yy} Td (${t.replace(/[\\()]/g, '\\$&')}) Tj ET`); };
  // Alinea a la derecha. Usa el ancho sin el margen extra de la negrita.
  const der = (t, x, yy, s, b, color) => poner(t, x - ancho(limpiar(t), s) * (b ? 1.06 : 1), yy, s, b, color);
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
  const lugar = alto => { if (y - alto < 75) { paginas.push([]); y = 790; } };
  const texto = (t, s = 11, b = false, color = NEGRO, x = 40, max = 515) => partir(t, max, s, b).forEach(f => { lugar(s + 5); poner(f, x, y, s, b, color); y -= s + 5; });

  // Encabezado
  const claves = { Gas: 'gas', Electricidad: 'electricidad', 'Refrigeración': 'refrigeracion', 'Cartelería': 'carteleria' };
  const rubros = [...new Set(p.items.map(i => i.rubro))];
  caja(0, 736, 595, 106, AZUL);
  caja(40, 764, 48, 48, BLANCO);
  poner(cfg.nombre_profesional.charAt(0), 54, 778, 30, true, AZUL);
  let tam = 20;
  while (tam > 11 && ancho(limpiar(cfg.nombre_profesional), tam, true) > 310) tam--;
  poner(cfg.nombre_profesional, 104, 798, tam, true, BLANCO);
  poner(Object.keys(claves).join(' · '), 104, 780, 9, false, BLANCO);
  poner([cfg.telefono && 'Tel. ' + cfg.telefono, cfg.cuit && 'CUIT ' + cfg.cuit].filter(Boolean).join(' · '), 104, 766, 9, false, BLANCO);
  const numero = 'PRE-' + String(p.numero).padStart(4, '0');
  der('PRESUPUESTO', 555, 806, 11, true, BLANCO);
  der(numero, 555, 787, 16, true, BLANCO);
  der('Fecha: ' + fechaAR(p.fecha), 555, 768, 9, false, BLANCO);
  const mats = rubros.filter(r => cfg['matricula_' + claves[r]]).map(r => `Mat. ${r}: ${cfg['matricula_' + claves[r]]}`);
  if (mats.length) poner(mats.join(' · '), 104, 748, 8, false, BLANCO);

  // Cliente
  y = 708;
  texto('CLIENTE', 9, true, GRIS);
  texto(c.nombre, 15, true);
  if (c.telefono) texto('Tel. ' + c.telefono, 10, false, GRIS);
  if (p.direccion_trabajo) texto('Dirección del trabajo: ' + p.direccion_trabajo, 10, false, GRIS);
  const hasta = new Date(p.fecha + 'T12:00:00Z'); hasta.setUTCDate(hasta.getUTCDate() + Number(p.vigencia_dias));
  texto('Presupuesto válido hasta el ' + fechaAR(hasta.toISOString().slice(0, 10)), 10, false, GRIS);

  // Detalle
  const encabezado = () => { caja(40, y - 8, 515, 24, SUAVE); poner('DETALLE DEL TRABAJO', 50, y, 9, true, AZUL); der('IMPORTE', 545, y, 9, true, AZUL); y -= 26; };
  y -= 14; lugar(80); encabezado();
  rubros.forEach(r => {
    p.items.filter(i => i.rubro === r).forEach(i => {
      const detalle = (i.descripcion || i.tipo) + (i.cantidad === 1 ? '' : ` (${String(i.cantidad).replace('.', ',')} x ${pesos(i.precio_unitario)})`);
      const filas = partir(detalle, 370, 11);
      if (y - filas.length * 15 - 20 < 75) { paginas.push([]); y = 790; encabezado(); }
      der(pesos(i.cantidad * i.precio_unitario), 545, y, 11);
      filas.forEach(f => { poner(f, 50, y, 11); y -= 15; });
      poner(r, 50, y, 8, false, GRIS); y -= 10;
      caja(40, y, 515, 0.8, '0.82 0.84 0.86'); y -= 17;
    });
  });

  // Total y condiciones
  lugar(50);
  caja(335, y - 24, 220, 36, AZUL);
  poner('TOTAL', 347, y - 10, 10, true, BLANCO);
  der(pesos(total(p)), 543, y - 11, 15, true, BLANCO);
  y -= 50;
  if (p.sena > 0) texto('Seña para comenzar: ' + pesos(p.sena), 11, true);
  if (cfg.forma_pago) texto('Forma de pago: ' + cfg.forma_pago);
  if (cfg.aclaraciones) { y -= 6; texto(cfg.aclaraciones, 10, false, GRIS); }
  lugar(70); y -= 45;
  texto('Acepto el presupuesto. Firma y aclaración: ______________________________', 10, false, GRIS);
  paginas.forEach(pg => pg.push(`0.82 0.84 0.86 rg 40 55 515 0.8 re f`, `BT ${GRIS} rg /F1 9 Tf 40 40 Td (${limpiar(cfg.nombre_profesional).replace(/[\\()]/g, '\\$&')}) Tj ET`));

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
