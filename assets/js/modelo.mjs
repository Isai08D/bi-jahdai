export const SECCIONES = [
  ["resumen", "Resumen ejecutivo", "⌂"], ["ventas", "Ventas y rentabilidad", "↗"],
  ["inventario", "Inventario y ABC/XYZ", "▦"], ["compras", "Compras y logística", "⇄"],
  ["clientes", "Clientes y marketing", "◎"], ["estrategia", "Estrategia y POA", "◇"],
  ["predictivo", "Pronóstico 2027", "⌁"], ["prescriptivo", "Recomendaciones", "✓"],
  ["acerca", "Acerca del proyecto", "ⓘ"],
];
const locale = "es-PE";
const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const entero = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const moneda = new Intl.NumberFormat(locale, { style: "currency", currency: "PEN", minimumFractionDigits: 2 });
const porcentaje = new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const porcentajePreciso = new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 4, maximumFractionDigits: 4 });
const mesCorto = new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" });
const mesLargo = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
const fechaLarga = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
const compacto = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });

export const mesEtiqueta = (v, corto = true) => (corto ? mesCorto : mesLargo).format(new Date(v+"-01T00:00:00Z"));
export const fechaEtiqueta = v => fechaLarga.format(new Date(v+"T00:00:00Z"));
export const humanizar = v => String(v).replaceAll("_", " ").replace(/^./u, s => s.toUpperCase());

export function formato(v, tipo, escala = 1_000_000, eje = false) {
  if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "—";
  if (tipo === "pen") return eje ? "S/ "+compacto.format(v / escala) : moneda.format(v / escala);
  if (tipo === "ratio") return porcentaje.format(v);
  if (tipo === "ratioPreciso") return porcentajePreciso.format(v);
  if (tipo === "num") return decimal.format(v);
  if (tipo === "int") return eje ? compacto.format(v) : entero.format(v);
  if (tipo === "mes") return mesEtiqueta(v);
  if (tipo === "fecha") return fechaEtiqueta(v);
  return String(v);
}

export function sumar(filas, campo) {
  const numeros = filas.map(fila => fila[campo]).filter(Number.isFinite);
  return numeros.length ? numeros.reduce((total, v) => total + v, 0) : null;
}
export const razon = (a, b) => Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? a / b : null;
export const periodo = (filas, f) => filas.filter(r => (!f.desde || r.mes >= f.desde) && (!f.hasta || r.mes <= f.hasta));
export const opciones = lista => [...new Set(lista)].sort((a,b) => a.localeCompare(b, locale));
export const solo = (filas, k, v) => v ? filas.filter(f => String(f[k]) === String(v)) : filas;
const diaMes = m => {
  const [a,n] = m.split("-").map(Number);
  return new Date(Date.UTC(a, n, 0)).getUTCDate();
};

export function comparable(datos, filtros) {
  const cobertura = new Map(datos.historia.finanzas.map(f => [f.mes, f.dias]));
  const pares = periodo(datos.historia.finanzas, filtros)
    .map(f => [f.mes, String(Number(f.mes.slice(0,4)) - 1) + f.mes.slice(4)])
    .filter(([a,b]) => cobertura.get(a) === diaMes(a) && cobertura.get(b) === diaMes(b));
  const ventas = solo(datos.historia.ventas, "sede", filtros.sede);
  const actual = new Set(pares.map(p => p[0]));
  const anterior = new Set(pares.map(p => p[1]));
  const a = sumar(ventas.filter(f => actual.has(f.mes)), "neto");
  const b = sumar(ventas.filter(f => anterior.has(f.mes)), "neto");
  return { pares, actual: a, anterior: b, valor: a === null || b === null ? null : razon(a - b, Math.abs(b)) };
}
export function ventasResumen(datos, filtros) {
  const ventas = solo(periodo(datos.historia.ventas, filtros), "sede", filtros.sede);
  const fin = filtros.sede ? [] : periodo(datos.historia.finanzas, filtros);
  const resultado = sumar(fin, "resultado");
  const docs = sumar(ventas, "documentos");
  return {
    neto: sumar(ventas, "neto"), resultado, docs, margen: razon(resultado, sumar(fin, "neto")),
    unidades: sumar(ventas, "unidades"), ticket: razon(sumar(ventas, "importe_vendido"), docs),
    descuento: razon(sumar(ventas, "descuento"), sumar(ventas, "bruto")), interanual: comparable(datos, filtros),
  };
}
export function inventarioResumen(d, f) {
  const cartera = solo(solo(solo(d.inventario.cartera, "categoria", f.categoria), "abc", f.abc), "sku", f.sku);
  const skus = new Set(cartera.map(r => r.sku));
  const stock = solo(d.inventario.stock, "sede", f.sede).filter(r => skus.has(r.sku));
  const conteos = solo(periodo(d.inventario.conteos, f), "sede", f.sede).filter(r => skus.has(r.sku));
  return {
    cartera, stock, conteos, disponibles: sumar(stock, "disponible"),
    exactitud: razon(sumar(conteos, "exactos"), sumar(conteos, "observaciones")),
    a: cartera.filter(x => x.abc === "A").length,
  };
}
export function comprasResumen(d, f) {
  const compra = solo(solo(periodo(d.logistica.compras, f), "sede", f.sede), "proveedor", f.proveedor);
  const servicio = solo(periodo(d.logistica.servicio, f), "sede", f.sede);
  return {compra, servicio, puntualidad: razon(sumar(servicio, "puntuales"), sumar(servicio, "elegibles"))};
}
export function clientesResumen(d, f) {
  const cohortes = solo(periodo(d.comercial.cohortes, f), "canal", f.canal);
  const rfm = solo(d.comercial.rfm, "segmento", f.segmento);
  return {cohortes, rfm, conversion: razon(sumar(cohortes, "convertidos"), sumar(cohortes, "contactos"))};
}
export function indicadorResumen(d, f) {
  const k = d.estrategia.indicadores.find(r => r.id === f.indicador);
  const obs = d.estrategia.observaciones.filter(r => r.indicador === k.id);
  const indicador = filas => k.agregacion === "RAZON" ? razon(sumar(filas, "numerador"), sumar(filas, "denominador")) : sumar(filas, "numerador");
  return {k, indicador, obs, valor: indicador(obs), metas: solo(solo(d.estrategia.metas, "indicador", k.id), "grano", f.grano)};
}
export function planResumen(d, f) {
  return {
    finanzas: periodo(d.planeacion.finanzas, f),
    demanda: solo(solo(periodo(d.planeacion.demanda, f), "sede", f.sede), "sku", f.sku),
  };
}
export function prescripcionResumen(d, f) {
  return {
    reposicion: solo(solo(d.planeacion.reposicion, "sede", f.sede), "sku", f.sku),
    precios: solo(d.planeacion.precios, "escenario", f.escenario),
    rutas: solo(d.planeacion.rutas, "ruta", f.ruta),
  };
}
export function agrupar(filas, etiqueta, campos) {
  const grupos = new Map();
  for (const f of filas) {
    const k = etiqueta(f);
    if (!grupos.has(k)) grupos.set(k, { clave: k, ...Object.fromEntries(campos.map(c => [c,null])) });
    const g = grupos.get(k);
    for (const c of campos) if (Number.isFinite(f[c])) g[c] = (g[c] ?? 0) + f[c];
  }
  return [...grupos.values()].sort((a,b) => String(a.clave).localeCompare(String(b.clave), locale));
}
export function filtrarOrdenar(filas, columnas, texto, columna, orden, escala) {
  const canon = s => s.toLocaleLowerCase(locale).normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const q = canon(texto.trim());
  return filas.filter(f => columnas.some(c => canon(formato(f[c.k], c.tipo, escala)).includes(q))).sort((a,b) => {
    const x = a[columna], y = b[columna];
    if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1;
    return orden * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), locale, {numeric:true}));
  });
}
