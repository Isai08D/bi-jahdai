import {agrupar, clientesResumen, comprasResumen, fechaEtiqueta, humanizar, indicadorResumen,
  inventarioResumen, mesEtiqueta, opciones, periodo, planResumen, prescripcionResumen,
  razon, solo, sumar, ventasResumen} from "./modelo.mjs";

const c = (k, label, tipo) => ({k, label, tipo});
const tarjeta = (label, valor, tipo, detalle, icono = "◆", tono = "") => ({label, valor, tipo, detalle, icono, tono});
const col = (k, nombre, estilo) => ({k, nombre, estilo});
const tabla = (titulo, filas, columnas, nota = "") => ({titulo, filas, columnas, nota});
const graf = (titulo, filas, series, unidad, tipo = "line", nota = "", eje = "mes") => ({titulo, filas, series, unidad, tipo, nota, eje});
const semaforo = (v, umbral = 0) => v == null ? "" : v >= umbral ? "positive" : "negative";
const kpiTipo = k => k.unidad === "PEN" ? "pen" : k.agregacion === "RAZON" ? "ratio" : "int";
const metaAnual = (d, id) => d.estrategia.metas.find(r=>r.indicador === id && r.grano === "anual");
const escenarioNombre = nombre => ({
  base: "Base", precio_mas_2: "Precio +2 %", descuento_mas_2pp: "Descuento +2 pp",
  precio_mas_2_descuento_menos_1pp: "Precio +2 %, descuento −1 pp",
})[nombre] || humanizar(nombre);
const sedeNombre = (d, code) => d.sedes.find(s => s.sede === code)?.nombre ?? code;
const porSede = (d, filas, campos) => agrupar(filas, r => sedeNombre(d,r.sede), campos);
const porMes = (filas, campos) => agrupar(filas, r => r.mes, campos).map(f => ({...f, mes:f.clave}));
const tope = (filas, campo, max=9) => [...filas].sort((a,b) => (b[campo] ?? -Infinity) - (a[campo] ?? -Infinity)).slice(0,max);
const naturaleza = ["Histórico sintético", "Histórico sintético", "Corte de inventario", "Histórico sintético", "Histórico sintético",
  "Planeación estratégica", "Pronóstico 2027", "Escenarios de decisión", "Proyecto universitario"];
export {naturaleza};

function finMeses(d, f, v) {
  const ventas = solo(periodo(d.historia.ventas, f), "sede", f.sede);
  const completo = solo(d.historia.ventas, "sede", f.sede);
  const pares = new Map(v.interanual.pares);
  return porMes(ventas, ["neto","documentos","unidades"]).map(r => {
    const fin = !f.sede && d.historia.finanzas.find(x => x.mes === r.mes);
    return {...r, anterior: sumar(completo.filter(x => x.mes === pares.get(r.mes)), "neto"),
      resultado: fin ? fin.resultado : null, margen: fin ? razon(fin.resultado,fin.neto) : null};
  });
}

function historico(d, f, resumen) {
  const v = ventasResumen(d,f);
  const filas = finMeses(d,f,v);
  const ventas = solo(periodo(d.historia.ventas,f), "sede", f.sede);
  const ranking = porSede(d, ventas, ["neto","documentos","unidades"]);
  const categorias = agrupar(solo(periodo(d.historia.categorias_venta,f), "sede", f.sede), x => x.categoria, ["neto"]);
  const porCategoria = tope(categorias,"neto");
  const cobertura = v.interanual.pares.length;
  const notaAA = cobertura ? cobertura + " pares de meses completos" : "Sin meses equivalentes en la selección";
  const empresa = f.sede ? "Disponible al seleccionar todas las sedes" : "Nivel empresa";
  const principales = [
    tarjeta("Ventas netas",v.neto,"pen","Descuentos y devoluciones incluidos","↗"),
    tarjeta("Resultado operativo",v.resultado,"pen",empresa,"▤"),
    tarjeta("Margen operativo",v.margen,"ratio",empresa,"◔"),
    tarjeta("Variación interanual",v.interanual.valor,"ratioPreciso",notaAA,"⇅",semaforo(v.interanual.valor)),
  ];
  const cards = resumen ? principales : [...principales,
    tarjeta("Documentos de venta",v.docs,"int","Recuento de documentos distintos","≡"),
    tarjeta("Unidades vendidas",v.unidades,"int","Unidades de las ventas confirmadas","▦")];
  return {
    sub: resumen ? "Desempeño comercial y financiero del histórico sintético de Mueblería JAHDAI." :
      "Ventas por sede y categoría con rentabilidad corporativa y periodos interanuales equivalentes.",
    aviso: f.sede ? "El filtro de sede aplica a ventas. Resultado y margen operativo tienen grano de empresa." :
      "Importes en soles · Resultado antes del impuesto a la renta.",
    cards,
    charts: [
      graf("Evolución mensual de ventas", filas, [col("neto","Ventas netas"),col("anterior","Año anterior comparable","dash")],
        "pen","line","La referencia interanual solo se muestra en meses con cobertura completa en ambos años."),
      resumen
        ? graf("Participación por sede",ranking.filter(r => r.neto > 0),[col("neto","Venta neta positiva")],"pen","donut","Participación dentro del periodo seleccionado.","clave")
        : graf("Ventas por categoría",porCategoria,[col("neto","Ventas netas")],"pen","horizontal","","clave"),
      ...(!resumen && !f.sede ? [graf("Resultado operativo mensual",filas,[col("resultado","Resultado operativo")],"pen","bar",
        "Ventas netas menos mercadería, flete y gastos operativos, a nivel empresa.")] : []),
    ],
    tables: [
      tabla("Cierre comercial por mes",filas,[c("mes","Mes","mes"),c("neto","Ventas netas","pen"),
        c("documentos","Documentos","int"),c("unidades","Unidades","int"),c("resultado","Resultado operativo","pen"),c("margen","Margen","ratio")]),
      ...(!resumen ? [tabla("Ventas por sede",ranking,[c("clave","Establecimiento"),c("neto","Ventas netas","pen"),
        c("documentos","Documentos","int"),c("unidades","Unidades","int")])] : []),
    ],
  };
}

function inventario(d,f) {
  const v = inventarioResumen(d,f);
  const stock = agrupar(v.stock,r => r.sku,["disponible"]);
  const porSku = new Map(stock.map(r => [r.clave,r.disponible]));
  const filas = v.cartera.map(r => ({...r, disponible:porSku.get(r.sku) ?? 0}));
  const stockCategoria = agrupar(filas,r => r.categoria,["disponible"]);
  const clases = agrupar(filas.map(r => ({...r,cantidad:1})),r => r.abc,["cantidad"]);
  return {
    sub:"Disponibilidad al corte, exactitud de conteo y clasificación de la cartera.",
    aviso:"Existencias al "+fechaEtiqueta(d.inventario.corte_stock)+". El periodo filtra conteos; ABC/XYZ conserva la clasificación corporativa de la corrida.",
    cards: [
      tarjeta("Existencias disponibles", v.disponibles, "int", "Al corte de inventario", "▦"),
      tarjeta("SKU de clase A", v.a, "int", "Clasificación del conjunto filtrado", "◇"),
      tarjeta("Exactitud de conteo", v.exactitud, "ratio", "Conteos exactos ÷ observaciones · referencia POA", "✓", semaforo(v.exactitud,metaAnual(d,"K06").meta)),
      tarjeta("Observaciones de conteo", sumar(v.conteos,"observaciones"), "int", "En el periodo seleccionado", "≡"),
    ],
    charts: [
      graf("Disponibilidad por categoría",stockCategoria,[col("disponible","Unidades disponibles")],"int","horizontal","","clave"),
      graf("Distribución ABC",clases,[col("cantidad","SKU")],"int","donut","Cartera corporativa.","clave"),
    ],
    tables: [tabla("Cartera y stock disponible",filas,[c("sku","SKU"),c("categoria","Categoría"),c("abc","ABC"),c("xyz","XYZ"),
      c("disponible","Disponibles","int"),c("neto","Ventas históricas empresa","pen"),c("cv","CV mensual","ratio")])],
  };
}

function compras(d,f) {
  const {compra,servicio,puntualidad} = comprasResumen(d,f);
  const meses = porMes(compra,["compra","flete","recibidas"]);
  const proveedores = agrupar(compra,r => r.proveedor,["compra","flete","recibidas","ordenes"]);
  const entregas = porMes(servicio,["puntuales","elegibles"]).map(r => ({...r,puntualidad:razon(r.puntuales,r.elegibles)}));
  return {
    sub:"Compras, recepción, flete y servicio de entrega por periodo.",
    aviso:"Proveedor filtra compras y recepción. La puntualidad usa entregas elegibles por sede, independientemente del proveedor.",
    cards:[
      tarjeta("Compras netas",sumar(compra,"compra"),"pen","Importe neto en el corte seleccionado","▤"),
      tarjeta("Órdenes de compra",sumar(compra,"ordenes"),"int","Órdenes distintas","≡"),
      tarjeta("Flete imputado",sumar(compra,"flete"),"pen","En recepciones de la selección","⇄"),
      tarjeta("Entregas a tiempo",puntualidad,"ratio","Puntuales ÷ elegibles · referencia POA","✓",semaforo(puntualidad,metaAnual(d,"K05").meta)),
    ],
    charts:[
      graf("Compras netas por proveedor",tope(proveedores,"compra"),[col("compra","Compras netas")],"pen","horizontal","","clave"),
      graf("Puntualidad de entregas",entregas,[col("puntualidad","Tasa de entregas a tiempo")],"ratio","line","Se agrupan los componentes antes de dividir."),
    ],
    tables:[tabla("Recepciones y flete por mes",meses,[c("mes","Mes","mes"),c("compra","Compras","pen"),
      c("recibidas","Unidades recibidas","int"),c("flete","Flete imputado","pen")])],
  };
}

function clientes(d,f) {
  const v = clientesResumen(d,f);
  const filas = porMes(v.cohortes,["contactos","convertidos"]);
  const canales = agrupar(v.cohortes,r=>r.canal,["contactos","convertidos"])
    .map(r=>({...r,tasa:razon(r.convertidos,r.contactos)}));
  const rfm = v.rfm.map(r => ({...r,clave:humanizar(r.segmento)}));
  return {
    sub:"Captación, conversión por cohorte y segmentación de compradores.",
    aviso:"La conversión sigue a los contactos hasta el corte. El periodo y el canal solo filtran captación; RFM conserva su ventana de análisis.",
    cards:[
      tarjeta("Contactos captados",sumar(v.cohortes,"contactos"),"int","Cohortes de la selección","◎"),
      tarjeta("Conversión de contactos",v.conversion,"ratio","Contactos convertidos ÷ contactos","↗"),
      tarjeta("Clientes clasificados RFM",sumar(rfm,"clientes"),"int","Compradores del segmento seleccionado","◇"),
      tarjeta("Clientes de alto valor",sumar(solo(rfm,"segmento","alto_valor"),"clientes"),"int","Criterio RFM de la corrida","✓"),
    ],
    charts:[
      graf("Captación y conversión por cohorte",filas,[col("contactos","Contactos"),col("convertidos","Convertidos")],"int","line"),
      graf("Composición de segmentos RFM",rfm,[col("clientes","Compradores")],"int","donut","Clasificación de la ventana histórica completa.","clave"),
    ],
    tables:[tabla("Conversión por canal de captación",canales,[c("clave","Canal"),c("contactos","Contactos","int"),
      c("convertidos","Convertidos","int"),c("tasa","Tasa de conversión","ratio")])],
  };
}

function estrategia(d,f) {
  const {k, indicador, obs, valor, metas} = indicadorResumen(d,f);
  const tipo = kpiTipo(k);
  const anual = metaAnual(d,k.id);
  const anualRiesgo = d.estrategia.riesgo.find(r=>r.indicador===k.id && r.grano==="anual");
  const historico = obs.map(r=>({...r,valor:indicador([r])}));
  const filas = metas.map(r=>({...r, clave:fechaEtiqueta(r.inicio), mes:r.inicio.slice(0,7)}));
  return {
    sub:"Balanced Scorecard y metas del POA, con el histórico de cada indicador como referencia.",
    aviso:"La meta 2027 es un compromiso de planificación. El histórico y el riesgo de escenario usan periodos distintos.",
    cards:[
      tarjeta("Indicador",k.id,"text",k.perspectiva,"◇"),
      tarjeta("Histórico sintético",valor,tipo,"Agregado de la ventana observada","↗"),
      tarjeta("Meta anual 2027",anual?.meta,tipo,"POA 2027 · grano anual","◎"),
      tarjeta("Riesgo anual",anualRiesgo ? humanizar(anualRiesgo.riesgo) : null,"text","Evaluación de escenario","!",
        anualRiesgo?.riesgo === "brecha_referencial" ? "negative" : ""),
    ],
    charts:[
      graf("Histórico · "+k.indicador,historico,[col("valor","Observado sintético")],tipo,"line"),
      graf("Metas · "+humanizar(f.grano),filas,[col("meta","Meta POA")],tipo,"bar",
        "Valores por periodo. Los umbrales porcentuales no se suman.",f.grano==="mensual" ? "mes" : "clave"),
    ],
    tables:[tabla("Calendario de metas de "+k.id,filas,[c("grano","Grano"),c("inicio","Inicio","fecha"),
      c("fin","Fin","fecha"),c("meta","Meta",tipo)])],
  };
}

function predictivo(d,f) {
  const v=planResumen(d,f);
  const ventas=solo(v.finanzas,"indicador","K01"), resultado=solo(v.finanzas,"indicador","K02");
  const conMetas = (filas,id) => filas.map(r=>({...r,meta:d.estrategia.metas.find(m=>
    m.indicador===id && m.grano==="mensual" && m.inicio.slice(0,7)===r.mes)?.meta ?? null}));
  const firma = [col("punto","Pronóstico"),col("meta","Meta POA","dash"),col("inferior","Límite inferior","bound"),col("superior","Límite superior","bound")];
  const auditoria=d.planeacion.auditoria.map(r=>({...r,serie:r.serie==="demanda" ? "Demanda SKU/sede" : r.serie}));
  const error=auditoria.find(r=>r.serie==="Demanda SKU/sede");
  const demanda=porSede(d,v.demanda,["unidades"]);
  return {
    sub:"Proyecciones mensuales 2027 con intervalos nominales y evaluación temporal.",
    aviso:"Los filtros de sede y SKU aplican a demanda. Ventas y resultado son corporativos. Los límites nominales del 80 % son mensuales.",
    cards:[
      tarjeta("Ventas pronosticadas",sumar(ventas,"punto"),"pen","Estimación del periodo seleccionado","↗"),
      tarjeta("Resultado pronosticado",sumar(resultado,"punto"),"pen","Estimación de empresa","▤"),
      tarjeta("Demanda estimada",sumar(v.demanda,"unidades"),"num","Unidades de los SKU y sedes seleccionados","▦"),
      tarjeta("WAPE de demanda",error?.wape,"ratio","Auditoría global · cobertura observada "+(error ? (100*error.cobertura_intervalo).toFixed(2)+" %" : "—"),"◎"),
    ],
    charts:[
      graf("Ventas, meta e incertidumbre",conMetas(ventas,"K01"),firma,"pen","line","Límites mensuales, sin agregarlos como intervalo anual."),
      graf("Demanda pronosticada por sede",demanda,[col("unidades","Unidades estimadas")],"num","horizontal","","clave"),
      graf("Resultado operativo pronosticado",conMetas(resultado,"K02"),firma,"pen","line"),
    ],
    tables:[tabla("Auditoría de modelos · métricas globales",auditoria,[c("serie","Serie"),c("modelo","Modelo"),
      c("mae","MAE","num"),c("rmse","RMSE","num"),c("wape","WAPE","ratio"),c("cobertura_intervalo","Cobertura","ratio")],
      "MAE y RMSE están en PEN para K01/K02 y en unidades para la demanda.")],
  };
}

function prescriptivo(d,f) {
  const v=prescripcionResumen(d,f);
  const repo=porSede(d,v.reposicion,["compra","seguridad","traslado"]);
  const rutas=v.rutas.map(r=>({...r,clave:humanizar(r.ruta)}));
  const precios=v.precios.map(r=>({...r,clave:escenarioNombre(r.escenario)+" · "+r.elasticidad}));
  const sin=sumar(v.reposicion,"sin_proveedor"), ahorro=sumar(rutas,"ahorro");
  return {
    sub:"Primera revisión de reposición, costos por ruta y sensibilidad del resultado anual.",
    aviso:"Escenarios 2027. Sede y SKU filtran reposición; ruta filtra el cálculo logístico y escenario filtra precios.",
    cards:[
      tarjeta("Compra sugerida",sumar(v.reposicion,"compra"),"int","Primera revisión de enero de 2027","▦"),
      tarjeta("Stock de seguridad",sumar(v.reposicion,"seguridad"),"int","Unidades según política del escenario","◇"),
      tarjeta("Sin proveedor de referencia",sin,"int","Requieren confirmación", "!",sin > 0 ? "negative":""),
      tarjeta("Ahorro logístico potencial",ahorro,"pen","Base menos óptimo en rutas elegibles","↗",ahorro > 0 ? "positive":""),
    ],
    charts:[
      graf("Reposición por sede",repo,[col("compra","Compra sugerida"),col("seguridad","Stock de seguridad")],"int","bar","","clave"),
      graf("Costo logístico por ruta",rutas,[col("base","Costo base"),col("optimo","Costo óptimo")],"pen","bar","La ruta sin proveedor no aporta ahorro.","clave"),
      graf("Sensibilidad anual de precios",precios,[col("diferencia","Cambio de resultado vs. base")],"pen","horizontal","Cada barra es un escenario y una elasticidad, no una observación.","clave"),
    ],
    tables:[
      tabla("Agenda priorizada",d.planeacion.prioridades,[c("orden","Prioridad","int"),c("accion","Acción gerencial"),c("impacto","Impacto de escenario","pen"),c("unidades","Unidades","int")]),
      tabla("Reposición por SKU y sede",v.reposicion.map(r=>({...r,sede:sedeNombre(d,r.sede)})),[
        c("sku","SKU"),c("sede","Sede"),c("compra","Compra","int"),c("seguridad","Seguridad","int"),c("sin_proveedor","Sin proveedor","int")]),
    ],
  };
}

const arquitectura = [
  {grupo:"Datos",clave:"ERP transaccional",tecnologia:"PostgreSQL · Supabase",descripcion:"Documentos, existencias, compras, ventas y finanzas."},
  {grupo:"Datos",clave:"Data Warehouse",tecnologia:"BigQuery Sandbox",descripcion:"Constelación de hechos y dimensiones, integración del POA."},
  {grupo:"Analítica",clave:"Cargas y modelos",tecnologia:"Python · Parquet · scikit-learn · Statsmodels · SciPy",descripcion:"Conciliación, segmentación, demanda, riesgo y optimización."},
  {grupo:"Presentación",clave:"Modelo y dashboard",tecnologia:"Power BI · DAX · TMDL · PBIR",descripcion:"Medidas y vistas de seguimiento para la gestión."},
  {grupo:"Presentación",clave:"Portal público",tecnologia:"HTML · CSS · JS · Apache ECharts",descripcion:"Consulta de un corte agregado y estático."},
];
function acerca(d,f) {
  const p=d.proyecto, filas=solo(arquitectura,"grupo",f.capa);
  const volum = [
    {grupo:"Datos",clave:"Tablas ERP",cantidad:p.tablas_erp}, {grupo:"Datos",clave:"Tablas DW",cantidad:p.dw.tablas},
    {grupo:"Analítica",clave:"Tablas analíticas",cantidad:p.analitica.tablas},
    {grupo:"Presentación",clave:"Medidas DAX",cantidad:p.power_bi.medidas_dax},
    {grupo:"Presentación",clave:"Páginas Power BI",cantidad:p.power_bi.paginas},
  ];
  const pasos = [
    {paso:1,clave:"Requerimientos",descripcion:"Indicadores gerenciales, granos y metas del POA."},
    {paso:2,clave:"Análisis de fuentes",descripcion:"Correspondencia con ERP transaccional y libro POA."},
    {paso:3,clave:"Modelo lógico",descripcion:"Hechos, dimensiones conformadas y reglas de agregación."},
    {paso:4,clave:"Integración",descripcion:"ETL, conciliación y lotes para análisis."},
  ];
  return {
    sub:"Arquitectura tecnológica, alcance académico y correspondencia con HEFESTO.",
    aviso:"Curso Inteligencia de Negocios · Escuela Profesional de Ingeniería de Sistemas · UNHEVAL.",
    cards:[
      tarjeta("Tablas ERP",p.tablas_erp,"int","Modelo transaccional","▦"),
      tarjeta("Registros sintéticos ERP",p.registros_erp_postcarga_sinteticos,"int","Conteo final postcarga","≡"),
      tarjeta("Tablas DW",p.dw.tablas,"int","Constelación dimensional","◇"),
      tarjeta("Tablas analíticas",p.analitica.tablas,"int","Minería y planeación","◎"),
    ],
    charts:[graf("Componentes por capa",solo(volum,"grupo",f.capa),[col("cantidad","Elementos")],"int","horizontal",
      "Los conteos corresponden a tipos de artefacto distintos.","clave")],
    tables:[
      tabla("Arquitectura tecnológica",filas,[c("grupo","Capa"),c("clave","Componente"),c("tecnologia","Tecnología"),c("descripcion","Alcance")]),
      tabla("HEFESTO · correspondencia con el desarrollo",pasos,[c("paso","Paso","int"),c("clave","Etapa"),c("descripcion","Aplicación en BI-JAHDAI")],
        "Lectura metodológica del diseño implementado."),
    ],
  };
}

const opcion = (k,v) => [k,v];
const filtro = (k,label,items,initial = "") => ({k,label,items,initial});
const lista = xs => opciones(xs).map(v=>opcion(v,humanizar(v)));
const todos = items => [["","Todos"],...items];
export function filtrosDe(seccion,d) {
  const futuro = seccion === "predictivo";
  const meses = futuro ? opciones(d.planeacion.finanzas.map(r=>r.mes)) : d.historia.finanzas.map(r=>r.mes);
  const fechas = meses.map(m=>[m,mesEtiqueta(m,false)]);
  const ventana = [filtro("desde","Desde",fechas,meses[0]),filtro("hasta","Hasta",fechas,meses.at(-1))];
  const sede = filtro("sede","Establecimiento",todos(d.sedes.map(r=>[r.sede,r.nombre])));
  const sku = filtro("sku","SKU",todos(lista(d.catalogo.map(r=>r.sku))));
  if (["resumen","ventas"].includes(seccion)) return [...ventana,sede];
  if (seccion==="inventario") return [...ventana,sede,filtro("categoria","Categoría",todos(lista(d.catalogo.map(r=>r.categoria)))),
    filtro("abc","Clase ABC",todos(lista(d.inventario.cartera.map(r=>r.abc)))),sku];
  if (seccion==="compras") return [...ventana,sede,filtro("proveedor","Proveedor",todos(lista(d.logistica.compras.map(r=>r.proveedor))))];
  if (seccion==="clientes") return [...ventana,filtro("canal","Canal de captación",todos(lista(d.comercial.cohortes.map(r=>r.canal)))),
    filtro("segmento","Segmento RFM",todos(lista(d.comercial.rfm.map(r=>r.segmento))))];
  if (seccion==="estrategia") return [filtro("indicador","Indicador",d.estrategia.indicadores.map(r=>[r.id,r.id+" · "+r.indicador]),"K01"),
    filtro("grano","Grano de metas",[["anual","Anual"],["mensual","Mensual"],["tramo_semanal","Tramo semanal"]],"mensual")];
  if (seccion==="predictivo") return [...ventana,sede,sku];
  if (seccion==="prescriptivo") return [sede,sku,filtro("ruta","Ruta logística",todos(lista(d.planeacion.rutas.map(r=>r.ruta)))),
    filtro("escenario","Escenario de precios",todos(opciones(d.planeacion.precios.map(r=>r.escenario)).map(e=>[e,escenarioNombre(e)])))];
  return [filtro("capa","Capa tecnológica",todos(lista(arquitectura.map(a=>a.grupo))))];
}

export const vistaDe = (s,d,f) => ({
  resumen:()=>historico(d,f,true), ventas:()=>historico(d,f,false), inventario:()=>inventario(d,f),
  compras:()=>compras(d,f), clientes:()=>clientes(d,f), estrategia:()=>estrategia(d,f),
  predictivo:()=>predictivo(d,f), prescriptivo:()=>prescriptivo(d,f), acerca:()=>acerca(d,f),
})[s]();
