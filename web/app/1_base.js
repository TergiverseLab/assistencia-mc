// ===== 1. BASE: utilidades, temporadas, navegación, botón Guardar =====
const APP_VERSION = "{{VERSION}}";
const SOCIA_AMOUNT = 20;            // alta del Casal de la Dona (pago único, va íntegro a Loli)
const DEFAULT_AMOUNT = 40;          // cuota mensual de Moviment Creatiu
const $ = id => document.getElementById(id);
const defAmount = () => Number($("p-default").value)||DEFAULT_AMOUNT;
const todayISO = () => { const d=new Date(); d.setMinutes(d.getMinutes()-d.getTimezoneOffset()); return d.toISOString().slice(0,10); };
const fmt = iso => { const [y,m,d]=String(iso).slice(0,10).split("-"); return `${d}/${m}/${y}`; };
const MESES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DIAS=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const cap = s => s ? s[0].toUpperCase()+s.slice(1) : s;
const monthName = ym => { const [y,m]=ym.split("-"); return `${MESES[+m-1]} ${y}`; };
const shortMonth = ym => { const [y,m]=ym.split("-"); return MESES[+m-1].slice(0,3)+" "+y.slice(2); };
const esc = s => String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hora = t => { if(!t) return ""; const d=new Date(t); if(isNaN(d)) return ""; return `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")} a las ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; };

let store=null, data={persons:{},sessions:{},pagos:{},settings:{},registre:[]};
const asocOn = () => !!(data.settings && data.settings.asociacion);
function setStatus(id,txt,cls){ const el=$(id); if(!el) return; el.textContent=txt; el.className="status"+(cls?" "+cls:""); }

// Temporadas de Moviment Creatiu. Las posteriores se calculan solas (septiembre a agosto).
const SEASONS=[{id:"T1",label:"T1 · febr–juny 2026",from:"2026-02",to:"2026-08"},{id:"T2",label:"T2 · 2026-27",from:"2026-09",to:"2027-08",years:"2026-27"}];
function seasonOf(ym){ const s=SEASONS.find(s=>ym>=s.from&&ym<=s.to); if(s) return s.id; const [y,m]=ym.split("-").map(Number); const st=m>=9?y:y-1; return `${st}-${String(st+1).slice(2)}`; }
const seasonLabel = id => id==="all" ? "Todas las temporadas" : (SEASONS.find(s=>s.id===id)||{label:"Temporada "+id}).label;
const curSeasonKey = () => seasonOf(todayISO().slice(0,7));
const sesSeason = k => seasonOf((data.sessions[k].date||k).slice(0,7));
const sesGroup = k => data.sessions[k].group || "";
const isSocia = (p) => !!(p.socia && p.socia.casal);   // Moviment Creatiu: "socia" = alta del Casal de la Dona pagada (una sola vez)
const SOCIA_K = "casal";
function activePersons(){ return Object.values(data.persons).filter(p=>p.active!==false).sort((a,b)=>a.name.localeCompare(b.name,"es")); }

// Asistencia: T2 (desde sept. 2026) con listas reales (reconstruidas con WhatsApp el 3/11/2026, y después la web).
// T1 (feb–jun 2026) sin listas: cada sesión = quien pagó ese mes − 0,5 (como mucho faltaba una; criterio de Mario, 3/11/2026).
// Desde el 1/11/2026 cada sesión registrada en la web cuenta lo que pone, también 0.
const LISTAS_WEB_DESDE="2026-11-01", LISTAS_REALES_DESDE="2026-09-01", FALTAS_ESTIMADAS=0.5;
const sesConLista = k => { const s=data.sessions[k]; const d=s.date||k; return d>=LISTAS_WEB_DESDE || (d>=LISTAS_REALES_DESDE && s.present.length+(s.others||[]).length>0); };
const sesAsisDirecta = k => { const s=data.sessions[k]; const d=s.date||k; const n=s.present.length+(s.others||[]).length; if(d>=LISTAS_WEB_DESDE) return n; if(!n) return null; return sesConLista(k) ? n : Math.max(0,n-FALTAS_ESTIMADAS); };
// grupo: si se está mirando un grupo (T1 matí / T1 tarda), la estimación sale de las sesiones de ese grupo, como en la hoja
const sesAsistencia = (k, grupo) => { const v=sesAsisDirecta(k); if(v!=null) return v;
  const d0=Date.parse((data.sessions[k].date||k)+"T12:00:00"); const se=sesSeason(k); let best=null, bd=Infinity;
  Object.keys(data.sessions).forEach(j=>{ if(j===k||sesSeason(j)!==se) return; if(grupo && grupo!=="all" && data.sessions[j].group && data.sessions[j].group!==grupo) return; const w=sesAsisDirecta(j); if(w==null) return; const dd=Math.abs(Date.parse((data.sessions[j].date||j)+"T12:00:00")-d0); if(dd<bd){ bd=dd; best=w; } });
  return best; };

// Bloqueo: lo pasado se ve cerrado. "Desbloquear para corregir" abre SOLO en este móvil y al instante; al guardar se vuelve a cerrar.
const abiertos=new Set();
// Cuotas igual que Asistencia: un mes con cuotas ya guardadas queda REGISTRADO (candado); se toca con "Corregir cuotas".
const mesRegistrado = month => !!(data.pagos[month] && Object.keys(data.pagos[month].rows||{}).length);
// Candado solo en meses pasados: el mes en curso (y los futuros, pagados por adelantado) siguen abiertos para ir marcando cuotas
const isLocked = month => month<todayISO().slice(0,7) && !abiertos.has("m:"+month) && mesRegistrado(month);
// candado cerrado (registrado) / abierto (corrigiendo)
const CANDADO='<svg class="candado" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const CANDADO_ABIERTO='<svg class="candado" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.8"/></svg>';
// Una sesión YA REGISTRADA (de cualquier día) queda cerrada: para cambiarla, "Corregir registro". Una nueva se marca directamente.
const isSesLocked = sid => { const s=sid?data.sessions[sid]:null; if(!s) return false; return !abiertos.has("s:"+sid); };

// ---------- navegación ----------
const views=["lista","pagos","hist","pers","res"];
let vistaActual="lista";
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
function show(v){
  if(vistaActual==="pers" && v!=="pers"){ clauMem=""; fitxes=null; document.querySelectorAll("#n-list .ficha").forEach(f=>f.dataset.datos=""); }
  vistaActual=v;
  document.querySelectorAll(".tab").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.view===v)));
  views.forEach(k=>$("view-"+k).hidden = k!==v);
  $("savebar").hidden = !(v==="lista"||v==="pagos");
  clearTimeout(flashT); flashOn=false; botonGuardar();
  if(v==="lista"){ if(!listaTocada()) setDate($("l-date").value, curSessionId); else applySesLock(); }
  if(v==="pagos") renderPagos();
  if(v==="hist") renderHistorial();
  if(v==="pers") renderPersons();
  if(v==="res") renderSummary();
  if(v!=="lista") refresh();
  window.scrollTo(0,0);
}

// ---------- botón Guardar: "Guardando…" al instante, bloqueado hasta terminar ----------
let guardando=false, flashT=null, flashOn=false;
// corrigiendo algo ya registrado → "Guardar cambios"; si es nuevo → "Guardar asistencia" / "Guardar cuotas"
const etiquetaGuardar = () => vistaActual==="pagos" ? (abiertos.has("m:"+curMonth) ? "Guardar cambios" : "Guardar cuotas")
                                                     : (curSessionId && abiertos.has("s:"+curSessionId) ? "Guardar cambios" : "Guardar asistencia");
function cortarFlash(){ if(flashOn){ clearTimeout(flashT); flashOn=false; } }
function botonGuardar(){ const b=$("save"); if(guardando||flashOn) return; b.classList.remove("saved","failed","busy"); b.textContent=etiquetaGuardar();
  b.disabled = vistaActual==="lista" ? isSesLocked(curSessionId) : vistaActual==="pagos" ? isLocked(curMonth) : false; }
function botonEstado(estado,txt){ const b=$("save"); clearTimeout(flashT); b.classList.remove("saved","failed","busy");
  if(estado==="busy"){ guardando=true; b.disabled=true; b.classList.add("busy"); b.textContent="Guardando…"; return; }
  guardando=false; flashOn=true; b.disabled=false; b.classList.add(estado==="ok"?"saved":"failed"); b.textContent=txt;
  flashT=setTimeout(()=>{ flashOn=false; botonGuardar(); },2500); }
$("save").addEventListener("click",()=>{ if(guardando) return; if(vistaActual==="lista") saveSession(); else if(vistaActual==="pagos") savePagos(); });

// ---------- aviso de texto: qué está pasando con la hoja de Google ----------
// Subiendo lo guardado / cargando datos nuevos / «al día ✓» un par de segundos al terminar
let syncAntes=false, syncT=null;
function avisoSync(activo, pendientes){
  const el=$("sync"); if(!el) return;
  const subiendo=!!(store && store.enviando && store.enviando());
  if(activo){ clearTimeout(syncT); syncT=null; el.textContent = subiendo ? "Guardado ✓ · subiendo a la hoja…" : "Cargando datos de la hoja de Google…"; el.hidden=false; syncAntes=true; return; }
  if(syncAntes && !pendientes && !(store && store.motivo)){ el.textContent="Hoja de Google al día ✓"; el.hidden=false; clearTimeout(syncT); syncT=setTimeout(()=>{ el.hidden=true; syncT=null; },1800); }
  else if(!syncT) el.hidden=true;   // si se está enseñando «al día ✓», se deja terminar
  syncAntes=false;
}
// ---------- avisos de cambios pendientes de subir ----------
// Aviso de cambios esperando: SOLO si un envío ha fallado de verdad (sin internet o puente antiguo).
// Mientras se está enviando, solo la barrita de carga de arriba ("Guardando en la hoja…").
function updPendientes(){
  const n = store && store.pending ? store.pending().length : 0; const b=$("banner");
  const enviando = !!(store && store.enviando && store.enviando()) || (typeof refreshing!=="undefined" && refreshing);
  $("carga").hidden = !enviando; avisoSync(enviando, n);
  if(n && !enviando && store.motivo){ b.hidden=false; b.className="banner warn"; b.innerHTML=`${esc(textoEspera())} <button class="btn ghost small" type="button" id="b-retry">Reintentar ahora</button>`;
    $("b-retry").onclick=async()=>{ $("b-retry").disabled=true; const antes=store.pending().length; await store.retry(); if(store.pending().length<antes) refresh(); updPendientes(); }; }
  else if(b.classList.contains("warn")){ b.hidden=true; b.className="banner"; b.textContent=""; }
}
function banner(txt,cls){ const b=$("banner"); if(b.classList.contains("warn")&&!txt) return; b.hidden=!txt; b.className="banner"+(cls?" "+cls:""); b.textContent=txt||""; }

// Confirmación dentro de la página (sin ventanas emergentes): sustituye una fila por la pregunta y dos botones
// peligro=true (eliminar, dar de baja): aviso resaltado y el botón destacado es "No"
function confirmar(fila, texto, si, alSi, peligro, alNo){
  const box=document.createElement("div"); box.className="confirm"+(peligro?" danger":""); box.setAttribute("role","alertdialog");
  box.innerHTML = peligro
    ? `<p><b>${esc(texto)}</b></p><div class="row"><button class="btn small no" type="button">No</button><button class="btn ghost small si" type="button">${esc(si)}</button></div>`
    : `<p>${esc(texto)}</p><div class="row"><button class="btn small si" type="button">${esc(si)}</button><button class="btn ghost small no" type="button">No</button></div>`;
  fila.hidden=true; fila.after(box);
  const bSi=box.querySelector(".si"), bNo=box.querySelector(".no"); const cerrar=()=>{ box.remove(); fila.hidden=false; };
  bNo.onclick=()=>{ cerrar(); if(alNo) alNo(); }; bSi.onclick=()=>{ cerrar(); alSi(); }; (peligro?bNo:bSi).focus();
}

// Por qué hay cambios esperando: sin internet, o la hoja todavía tiene el puente antiguo. Lo guardado no se pierde.
function textoEspera(){
  return store && store.motivo==="puente"
    ? "La hoja todavía tiene el puente antiguo: falta publicar la nueva versión (Implementar › Gestionar implementaciones › Nueva versión). Lo guardado no se pierde: subirá en cuanto esté."
    : "Sin conexión. La información se actualizará cuando vuelvas a tener conexión.";
}
const textoEsperaCorto = () => store && store.motivo==="puente" ? "Pendiente: falta actualizar el puente de la hoja" : "Sin conexión";

// Desde cuándo viene alguien: la primera sesión en la que consta o el primer mes que pagó (no el campo "alta",
// que en las importaciones quedó con la fecha de la importación). Devuelve "AAAA-MM" o "".
function desdeCuando(pid){
  let min="";
  Object.keys(data.sessions).forEach(k=>{ const s=data.sessions[k]; if(s.present.includes(pid)){ const m=(s.date||k).slice(0,7); if(!min||m<min) min=m; } });
  Object.keys(data.pagos).forEach(m=>{ if((data.pagos[m].rows||{})[pid] && (!min||m<min)) min=m; });
  const p=data.persons[pid]; if(p&&p.from&&(!min||p.from<min)) min=p.from;
  return min;
}
// ¿Estaba ya en el taller ese mes? (para no meter a nadie en listas y cuotas de meses anteriores a su alta)
const enTallerEn = (p, ym) => { const d=desdeCuando(p.id); return !d || d<=ym; };
const textoDesde = pid => { const m=desdeCuando(pid); return m ? `en el taller desde ${monthName(m)} (${seasonOf(m)})` : ""; };
