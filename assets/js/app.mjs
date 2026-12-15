import {SECCIONES, fechaEtiqueta, filtrarOrdenar, formato, mesEtiqueta} from "./modelo.mjs";
import {filtrosDe, naturaleza, vistaDe} from "./vistas.mjs";

const $ = id => document.getElementById(id);
const mobile = matchMedia("(max-width: 790px)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const vistas = new Map();
const graficos = new Map();
let datos, actual = "resumen", filtroDefs = [];
const lectura = (k, defecto) => { try { return localStorage.getItem(k) ?? defecto; } catch { return defecto; } };
const guardar = (k,v) => { try { localStorage.setItem(k,v); } catch { /* Persistencia opcional. */ } };

function element(tag, clase, texto) {
  const nodo = document.createElement(tag);
  if (clase) nodo.className = clase;
  if (texto !== undefined && texto !== null) nodo.textContent = texto;
  return nodo;
}

function cambiaTema(tema) {
  const oscuro = tema === "dark";
  document.documentElement.dataset.theme = oscuro ? "dark" : "light";
  $("theme").setAttribute("aria-pressed", String(oscuro));
  $("theme").setAttribute("aria-label", oscuro ? "Activar modo claro" : "Activar modo oscuro");
  guardar("jahdai.tema", oscuro ? "dark" : "light");
}
cambiaTema(lectura("jahdai.tema", "light"));

function menuAbierto(abierto, restaurarFoco = false) {
  document.body.classList.toggle("menu-open", mobile.matches && abierto);
  $("scrim").hidden = !mobile.matches || !abierto;
  const expandido = mobile.matches ? abierto : !document.body.classList.contains("compact");
  $("menu").setAttribute("aria-expanded", String(expandido));
  $("menu").setAttribute("aria-label", mobile.matches ? (abierto ? "Cerrar menú" : "Abrir menú") :
    (expandido ? "Contraer menú" : "Expandir menú"));
  $("sidebar").inert = mobile.matches && !abierto;
  if (restaurarFoco) $("menu").focus();
}
menuAbierto(false);
mobile.addEventListener("change", () => menuAbierto(false));
$("menu").addEventListener("click", () => {
  if (mobile.matches) {
    const abrir = !document.body.classList.contains("menu-open");
    menuAbierto(abrir);
    if (abrir) $("navigation").querySelector('[aria-current="page"]')?.focus();
  } else {
    document.body.classList.toggle("compact");
    menuAbierto(false);
  }
});
$("scrim").addEventListener("click", () => menuAbierto(false, true));
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && document.body.classList.contains("menu-open")) menuAbierto(false,true);
});
$("theme").addEventListener("click", () => {
  cambiaTema(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  if (datos) dibujarContenido();
});

for (const [id, nombre, icono] of SECCIONES) {
  const link = element("a", "nav-link");
  link.href = "#" + id;
  link.title = nombre;
  link.setAttribute("aria-label", nombre);
  const ic = element("span","nav-icon",icono);
  ic.setAttribute("aria-hidden","true");
  link.append(ic,element("span","nav-label",nombre));
  link.addEventListener("click",() => menuAbierto(false));
  $("navigation").append(link);
}

function ruta() {
  const id = location.hash.slice(1);
  return SECCIONES.some(r => r[0] === id) ? id : actual;
}

function activar(foco = false) {
  actual = ruta();
  const idx = SECCIONES.findIndex(r => r[0] === actual);
  $("title").textContent = SECCIONES[idx][1];
  $("breadcrumb").textContent = SECCIONES[idx][1];
  $("nature").textContent = naturaleza[idx];
  for (const a of $("navigation").children) {
    if (a.hash === "#" + actual) a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  }
  document.title = SECCIONES[idx][1] + " | BI-JAHDAI";
  if (datos) {
    filtroDefs = filtrosDe(actual, datos);
    if (!vistas.has(actual)) vistas.set(actual, Object.fromEntries(filtroDefs.map(f => [f.k,f.initial])));
    pintarFiltros();
    dibujarContenido();
  }
  if (foco && location.hash !== "#contenido") $("title").focus();
}
addEventListener("hashchange", () => activar(true));

function pintarFiltros() {
  $("filters").hidden = false;
  const zona = $("filter-fields");
  zona.replaceChildren();
  const f = vistas.get(actual);
  for (const def of filtroDefs) {
    const label = element("label",null,def.label);
    const select = element("select");
    select.name = def.k;
    for (const [value, texto] of def.items) {
      const item = element("option",null,texto);
      item.value = value;
      select.append(item);
    }
    select.value = f[def.k];
    label.append(select);
    zona.append(label);
  }
}
$("filters").addEventListener("change",e => {
  if (!(e.target instanceof HTMLSelectElement)) return;
  const f = vistas.get(actual), k = e.target.name;
  f[k] = e.target.value;
  if (f.desde && f.hasta && f.desde > f.hasta) {
    const ajustado = k === "desde" ? "hasta" : "desde";
    f[ajustado] = f[k];
    $("filters").elements.namedItem(ajustado).value = f[k];
  }
  dibujarContenido();
});
$("filters").addEventListener("reset",e => {
  e.preventDefault();
  vistas.set(actual,Object.fromEntries(filtroDefs.map(f => [f.k,f.initial])));
  pintarFiltros();
  dibujarContenido();
  $("status").textContent = "Filtros restablecidos. " + $("status").textContent;
});

function dibujarContenido() {
  resize.disconnect();
  for (const {chart} of graficos.values()) chart?.dispose();
  graficos.clear();
  const v = vistaDe(actual,datos,vistas.get(actual));
  $("subtitle").textContent = v.sub;
  $("status").classList.remove("error");
  $("status").textContent = v.aviso || "";
  $("kpis").replaceChildren(...v.cards.map(pintarTarjeta));
  $("charts").replaceChildren(...v.charts.map(pintarGrafico));
  for (const plot of graficos.keys()) resize.observe(plot);
  $("tables").replaceChildren(...v.tables.map(spec=>pintarTabla(spec)));
  if (actual === "acerca") {
    const a = element("a",null,"Referencia de la metodología HEFESTO");
    a.href = "https://www.dataprix.com/files/DWH_Metodologia_HEFESTO-V1.0.pdf";
    const p = element("p","panel-note");
    p.append(a);
    $("tables").append(p);
  }
}

function pintarTarjeta(k) {
  const card = element("article","kpi");
  const head = element("div","kpi-header");
  const icono = element("span","kpi-icon",k.icono);
  icono.setAttribute("aria-hidden","true");
  head.append(element("span","kpi-label",k.label),icono);
  card.append(head,element("strong","kpi-value "+k.tono,formato(k.valor,k.tipo,datos.escala_monetaria)),element("p",null,k.detalle));
  return card;
}

function pintarTabla(spec, compacta = false) {
  const panel = element("section",compacta ? "tabla-accesible" : "panel");
  if (!compacta) {
    const head = element("div","panel-heading");
    head.append(element("h2",null,spec.titulo));
    if (spec.nota) head.append(element("p","panel-note",spec.nota));
    panel.append(head);
  }
  const barra = element("div","table-toolbar");
  const buscar = element("input");
  buscar.type = "search"; buscar.placeholder = "Buscar en la tabla";
  buscar.setAttribute("aria-label","Buscar en "+spec.titulo);
  const cuenta = element("span",null);
  cuenta.setAttribute("role","status");
  barra.append(buscar,cuenta);
  const region = element("div","table-scroll");
  region.tabIndex = 0; region.setAttribute("role","region"); region.setAttribute("aria-label",spec.titulo);
  const t = element("table");
  t.setAttribute("aria-label",spec.titulo);
  const filaH = element("tr");
  const encabezado = element("thead");
  encabezado.append(filaH);
  const cuerpo = element("tbody");
  t.append(encabezado,cuerpo);
  region.append(t);
  const pagina = element("div","pagination");
  const nota = element("span");
  const botones = element("div");
  const prev = element("button","table-button","Anterior");
  const next = element("button","table-button","Siguiente");
  prev.type = next.type = "button";
  botones.append(prev,next);
  pagina.append(nota,botones);
  panel.append(barra,region,pagina);

  let col = spec.columnas[0].k, orden = 1, indice = 0;
  const porPagina = 8;
  const cabezas = new Map();
  for (const c of spec.columnas) {
    const th = element("th");
    th.scope = "col";
    const btn = element("button",null,c.label);
    btn.type = "button";
    btn.setAttribute("aria-label", "Ordenar por "+c.label);
    btn.addEventListener("click",() => {
      orden = col === c.k ? -orden : 1; col = c.k; indice = 0; llenar();
    });
    th.append(btn); filaH.append(th); cabezas.set(c.k,{th,btn});
  }
  function llenar() {
    for (const c of spec.columnas) {
      const {th,btn} = cabezas.get(c.k);
      const activo = c.k === col;
      th.setAttribute("aria-sort",activo ? (orden > 0 ? "ascending" : "descending") : "none");
      btn.textContent = c.label + (activo ? (orden > 0 ? " ↑" : " ↓") : "");
    }
    const filas = filtrarOrdenar(spec.filas,spec.columnas,buscar.value,col,orden,datos.escala_monetaria);
    const desde = indice*porPagina;
    cuenta.textContent = filas.length + (filas.length === 1 ? " fila" : " filas");
    cuerpo.replaceChildren();
    if (!filas.length) {
      const tr = element("tr"), td = element("td","empty","Sin filas para la selección.");
      td.colSpan = spec.columnas.length;
      tr.append(td); cuerpo.append(tr);
    }
    for (const fila of filas.slice(desde,desde+porPagina)) {
      const tr = element("tr");
      for (const c of spec.columnas) tr.append(element("td",typeof fila[c.k] === "number" ? "numeric" : null,formato(fila[c.k],c.tipo,datos.escala_monetaria)));
      cuerpo.append(tr);
    }
    nota.textContent = filas.length ? (desde+1)+"–"+Math.min(desde+porPagina,filas.length)+" de "+filas.length : "Sin resultados";
    prev.disabled = indice === 0;
    next.disabled = desde + porPagina >= filas.length;
  }
  buscar.addEventListener("input",() => { indice=0; llenar(); });
  prev.addEventListener("click",() => { indice--; llenar(); });
  next.addEventListener("click",() => { indice++; llenar(); });
  llenar();
  return panel;
}

function pintarGrafico(spec) {
  const panel = element("article","panel");
  const head = element("div","panel-heading"), title = element("h2",null,spec.titulo);
  head.append(title);
  if (spec.nota) head.append(element("p","panel-note",spec.nota));
  const plot = element("div","plot");
  plot.setAttribute("role","img");
  plot.setAttribute("aria-label",spec.titulo+"; consulta los datos del gráfico para obtener valores exactos");
  panel.append(head,plot);
  const existen = spec.filas.some(r => spec.series.some(s => Number.isFinite(r[s.k])));
  if (!existen || !window.echarts) {
    plot.classList.add("empty");
    plot.textContent = existen ? "El gráfico no se pudo cargar. Consulta los datos del gráfico." : "Sin datos para los filtros actuales.";
  } else {
    graficos.set(plot,{spec,chart:null});
  }
  const details = element("details","chart-details");
  details.append(element("summary",null,"Datos del gráfico"));
  details.append(pintarTabla({
    titulo:spec.titulo, filas:spec.filas,
    columnas:[{k:spec.eje,label:"Periodo o grupo",tipo:spec.eje==="mes" ? "mes" : undefined},
      ...spec.series.map(s=>({k:s.k,label:s.nombre,tipo:spec.unidad}))],
  },true));
  panel.append(details);
  return panel;
}

function opcionesGrafico(spec) {
  const cs = getComputedStyle(document.documentElement);
  const color = nombre => cs.getPropertyValue(nombre).trim();
  const oscuro = document.documentElement.dataset.theme === "dark";
  const paleta = oscuro ? ["#79a9df","#efc969","#6bd0bc","#be9eea","#ff9291"] :
    ["#285e94","#ae8121","#237d76","#7656a5","#ad474d"];
  const etiquetas = spec.filas.map(r=>spec.eje==="mes" ? mesEtiqueta(r.mes) : String(r[spec.eje]));
  const valor = (v,eje=false) => formato(v,spec.unidad,datos.escala_monetaria,eje);
  const compacto = window.innerWidth < 790;
  const movimientos = !reducedMotion.matches;
  const base = {
    animation: movimientos, animationDuration: 260, color:paleta,
    textStyle:{fontFamily:"Segoe UI, sans-serif",color:color("--ink")},
    aria:{enabled:true,description:spec.titulo},
    legend:{type:"scroll",bottom:0,left:"center",textStyle:{color:color("--muted"),fontSize:11}},
    tooltip:{
      trigger:spec.tipo==="donut" ? "item" : "axis", renderMode:"richText", confine:true,
      backgroundColor:color("--panel"),borderColor:color("--line"),textStyle:{color:color("--ink")},
      formatter: p => Array.isArray(p) ? [p[0]?.axisValueLabel ?? "",...p.map(x=>x.seriesName+": "+valor(x.value))].join("\n") :
        p.name+": "+valor(p.value)+(Number.isFinite(p.percent) ? " · "+p.percent+" %" : ""),
    },
  };
  if (spec.tipo === "donut") {
    return {...base,series:[{type:"pie",radius:["43%","66%"],center:["50%","44%"],
      label:{show:!compacto,color:color("--muted"),formatter:"{d} %"},
      data:spec.filas.map((r,i)=>({name:etiquetas[i],value:r[spec.series[0].k]})).filter(r=>r.value>0)}]};
  }
  const horizontal = spec.tipo==="horizontal";
  const leyenda = spec.series.length > 1;
  const grid = {top:21,left:12,right:22,bottom:leyenda ? 42 : 18,containLabel:true};
  const category = {type:"category",data:etiquetas,inverse:horizontal,
    axisLine:{lineStyle:{color:color("--line")}},axisTick:{show:false},
    axisLabel:{color:color("--muted"),fontSize:10,hideOverlap:true,width:horizontal ? (compacto?94:130) : 65,overflow:"truncate"}};
  const quantity = {type:"value",axisLabel:{color:color("--muted"),formatter:v=>valor(v,true),fontSize:10},
    splitLine:{lineStyle:{color:color("--line"),type:"dashed"}}};
  const series = spec.series.map((s,i)=>{
    const tipo = spec.tipo==="line" ? "line" : "bar", line = s.estilo;
    const colorSerie = line==="bound" ? (i===2 ? "#819bb8" : "#5d799d") : paleta[i % paleta.length];
    return {name:s.nombre,type:tipo,data:spec.filas.map(r=>r[s.k]),smooth:tipo==="line" && !line,
      showSymbol:spec.filas.length<5,connectNulls:false,
      ...(tipo==="line" ? {lineStyle:{color:colorSerie,width:line ? 1.5 : 2.6,type:line ? "dashed":"solid"},
        itemStyle:{color:colorSerie},...(i===0 && !line ? {areaStyle:{opacity:.065}}:{})} :
        {barMaxWidth:34,itemStyle:{borderRadius:horizontal?[0,5,5,0]:[5,5,0,0],color:colorSerie}})};
  });
  return {...base,grid,legend:{...base.legend,show:leyenda},
    xAxis:horizontal?quantity:category,yAxis:horizontal?category:quantity,series};
}

const resize = new ResizeObserver(entries => {
  for (const {target,contentRect} of entries) {
    const grafico = graficos.get(target);
    const width = Math.floor(contentRect.width);
    const height = Math.floor(contentRect.height);
    if (!grafico || !width || !height) continue;
    const {chart,spec} = grafico;
    if (!chart) {
      grafico.chart = window.echarts.init(target,null,{renderer:"canvas",width,height});
      grafico.chart.setOption(opcionesGrafico(spec));
    } else if (chart.getWidth() !== width || chart.getHeight() !== height) {
      chart.resize({width,height});
    }
  }
});

async function cargar() {
  $("status").textContent = "Cargando los datos del portal…";
  $("status").classList.remove("error");
  try {
    const url = new URL("../../data/portal.json",import.meta.url);
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("HTTP "+resp.status);
    const payload = await resp.json();
    if (payload.version !== 1 || !payload.historia?.finanzas?.length || !payload.planeacion?.finanzas?.length) throw new Error("Contrato desconocido");
    datos = payload;
    $("cutoff").textContent = "Histórico al "+fechaEtiqueta(datos.corte);
    activar();
  } catch (error) {
    $("status").classList.add("error");
    const reintentar = element("button","table-button","Reintentar");
    reintentar.type = "button";
    reintentar.addEventListener("click",cargar);
    $("status").replaceChildren(document.createTextNode("No se pudo abrir el corte local. Comprueba que el portal se sirve por HTTP. "),reintentar);
  }
}
activar();
cargar();
