// ════════════════════════════════════════════════════════════════════════════
//  MOTORSPHERE · Pantalla Standings — Fase 2
//  Pestañas: Pilotos · Equipos · Evolución · Histórico · Simular
// ════════════════════════════════════════════════════════════════════════════
import { useState, useEffect, useMemo } from "react";
import Icon from "../icons.jsx";
import Flag from "../components/Flag.jsx";
import EstadoVacio from "../components/EstadoVacio.jsx";
import { STANDINGS_DATA, CHAMPIONSHIP_HISTORY, CHAMPIONS_HISTORY } from "../../data/standings.js";
import { SUB_STANDINGS_DATA, MULTI_CHAMP } from "../../data/subChampionships.js";
import { UPCOMING_RACES, normRaceSeries } from "../../data/calendar.js";
import { useMediaQuery } from "../useMediaQuery.js";
import { useLiveStandings } from "../useLiveStandings.js";
import { SERIES_KEY as KEY } from "../../data/seriesKeys.js";
import { useI18n } from "../../i18n/contexto.js";
import { estadoTitulo, estadoTituloEquipos } from "../../data/titulo.js";
import { TEMPORADA } from "../../config/temporada.js";
import { temporadaDeDatos } from "../../data/temporadaDeDatos.js";
import { ANIO_PARRILLAS, tablaSiguiente } from "../../data/parrillas.js";

// Temporadas que se pueden ver en cada categoría: las seis anteriores
// (clasificación final archivada), la que está en curso y la siguiente (su
// parrilla, a cero). La que no esté archivada en una serie lo dice.
const ANIOS_ARCHIVO = 6;
const TEMPORADAS = [
  ...Array.from({ length: ANIOS_ARCHIVO }, (_, i) => TEMPORADA - ANIOS_ARCHIVO + i),
  TEMPORADA, ...(ANIO_PARRILLAS > TEMPORADA ? [ANIO_PARRILLAS] : []),
];

const LINE = ["#f2ca50","#a855f7","#34d399","#60a5fa","#ef4444"];

// Puntos por posición según la serie
const PTS_TABLE = {
  f1:           [25,18,15,12,10,8,6,4,2,1],
  motogp:       [25,20,16,13,11,10,9,8,7,6,5,4,3,2,1],
  moto2:        [25,20,16,13,11,10,9,8,7,6,5,4,3,2,1],
  moto3:        [25,20,16,13,11,10,9,8,7,6,5,4,3,2,1],
  indycar:      [50,40,35,32,30,28,26,24,22,20,19,18,17,16,15,14,13,12,11,10],
  worldsbk:     [25,20,16,13,11,10,9,8,7,6,5,4,3,2,1],
  formula_e:    [25,18,15,12,10,8,6,4,2,1],
  nascar:       [40,35,34,33,32,31,30,29,28,27,26,25,24,23,22,21,20,19,18,17],
};
const defaultPts = [25,18,15,12,10,8,6,4,2,1];

function fmtCountdown(ts, enCurso) {
  const diff = ts - Date.now();
  if (diff <= 0) return enCurso;
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  if (d > 0) return `${d}d ${h}h`;
  const m = Math.floor((diff % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// Los driverLabel/teamLabel/carLabel de los datos vienen en español ("Pilotos
// Hypercar", "Coches LMP2"...). Se traduce palabra a palabra: las etiquetas de
// clase técnica (Hypercar, LMP2, GT3...) son jerga internacional y se dejan tal cual.
const LABEL_WORDS = {
  "Pilotos": "standings.label.drivers",
  "Pilotas": "standings.label.driversF",
  "Equipos": "standings.label.teams",
  "Constructores": "standings.label.constructors",
  "Fabricantes": "standings.label.manufacturers",
  "Motores": "standings.label.engines",
  "Coches": "standings.label.cars",
};
function translateLabel(raw, t) {
  if (!raw) return raw;
  return raw.split(" ").map(w => (LABEL_WORDS[w] ? t(LABEL_WORDS[w]) : w)).join(" ");
}

export default function Standings({ series }) {
  const { t, lang } = useI18n();
  const multiConf = MULTI_CHAMP[series];
  const [subChamp, setSubChamp] = useState(null);
  const [tab, setTab] = useState("drivers");
  // La temporada elegida se mantiene al cambiar de categoría: quien mira la
  // parrilla de 2027 quiere verla en todas.
  const [anio, setAnio] = useState(TEMPORADA);

  useEffect(() => {
    setTab("drivers");
    setSubChamp(null);
  }, [series]);

  const activeSub = multiConf
    ? (subChamp && multiConf.subs.includes(subChamp) ? subChamp : multiConf.subs[0])
    : null;

  let d;
  if (multiConf && activeSub) {
    const subKey = multiConf.standingsKey[activeSub];
    d = SUB_STANDINGS_DATA[subKey] || STANDINGS_DATA[subKey] || null;
  } else {
    const key = KEY[series];
    d = key ? STANDINGS_DATA[key] : null;
  }

  // La vista completa (pestañas, evolución, resultados, campeón) es la del año
  // de los datos de la tabla. Entre el cierre de una temporada y la primera
  // carrera de la siguiente, ese año es el pasado: la temporada en curso se
  // enseña como su parrilla a cero y la cerrada conserva su vista completa.
  const otraTemporada = anio !== temporadaDeDatos(d);

  // Clave con la que preguntar por el título. Con sub-campeonatos (WEC por
  // clases, IMSA…) la que manda es la del sub, no la de la serie padre: cada
  // clase tiene su propio campeón.
  const claveTitulo = multiConf && activeSub ? multiConf.standingsKey[activeSub] : KEY[series];

  const compact = useMediaQuery("(max-width: 640px)");

  // Clasificación en vivo (F1 vía Jolpica · MotoGP/Moto2/Moto3 vía motogp.com).
  // "cached" = la API falló pero servimos los últimos datos buenos guardados.
  // Sin efecto en el resto de series ni con FLAGS.STANDINGS_LIVE apagado (defecto).
  const live = useLiveStandings(series, d?.teams);
  const liveOk = live.status === "ready" || live.status === "cached";
  const liveDrivers = liveOk ? live.data.drivers : null;
  const liveTeams   = liveOk ? live.data.teams   : null;

  // Próxima carrera de la serie activa
  // Marca del primero de cada tabla. `estadoTitulo` ya devuelve el lider ademas
  // del campeon, y devuelve "no aplica" donde la pregunta no tiene sentido
  // (NASCAR y sus playoffs, series sin tope de puntos por ronda conocido): ahi
  // no se marca nada, que es lo correcto.
  const marcaDe = (est) => est.campeon ? { tipo:"campeon", nombre:est.campeon.name }
                         : est.lider   ? { tipo:"lider" }
                         : null;
  const marcaPilotos = marcaDe(estadoTitulo(claveTitulo, d));
  const marcaEquipos = marcaDe(estadoTituloEquipos(claveTitulo, d));

  const nextRace = useMemo(() => {
    const now = Date.now();
    return UPCOMING_RACES
      .filter(r => normRaceSeries(r.series) === series && r.ts > now - 3600000)
      .sort((a, b) => a.ts - b.ts)[0] || null;
  }, [series]);

  const TABS = [
    { id:"drivers",   label: d?.cars ? translateLabel(d.carLabel || "Coches", t) : translateLabel(d?.driverLabel || "Pilotos", t) },
    { id:"teams",     label: t("standings.tabs.teams") },
    { id:"evolution", label: t("standings.tabs.evolution") },
    { id:"champions", label: t("standings.tabs.champions") },
    { id:"simulator", label: t("standings.tabs.simulator") },
  ];

  if (!d) return <Bare series={series} t={t} />;

  return (
    <section className="ms-fade" style={{ height:"100%", display:"flex", flexDirection:"column", overflow:"hidden" }}>
      {/* Header */}
      <div style={{ padding:"18px 28px 0", borderBottom:"1px solid var(--c-line)", background:"var(--c-surface)" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          <div className="ms-label" style={{ color:"var(--c-textDim)" }}>
            {otraTemporada ? anio : <>
              {d.season} · {t("standings.round", { done:d.done, rounds:d.rounds })} · {d.last}
              {d.actualizado && <> · {t("standings.updated", { date: new Date(d.actualizado).toLocaleDateString(lang, { day:"numeric", month:"short", year:"numeric" }) })}</>}
            </>}
          </div>
          {!otraTemporada && live.status !== "idle" && <LiveBadge status={live.status} updatedAt={live.updatedAt} series={series} t={t} />}
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:12, flexWrap:"wrap", marginTop:4 }}>
          <h1 className="ms-display" style={{ margin:0, fontSize:30, fontWeight:700, flex:"1 1 auto" }}>{d.name}</h1>
          <div role="tablist" aria-label={t("standings.temporada.aria")}
            style={{ display:"flex", gap:4, overflowX:"auto", maxWidth:"100%", scrollbarWidth:"none" }}>
            {TEMPORADAS.map(y => (
              <button key={y} role="tab" aria-selected={anio === y} onClick={() => setAnio(y)}
                style={yearChip(anio === y)}>
                {y}
                {y === TEMPORADA && (
                  <span aria-hidden="true" style={{ width:4, height:4, marginLeft:5, background:"var(--c-green)",
                    display:"inline-block", verticalAlign:"middle" }} />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Selector de sub-campeonato */}
        {multiConf && (
          <div role="tablist" aria-label={t("standings.subChampsAria", { series })}
            style={{ display:"flex", gap:6, marginTop:12, overflowX:"auto", paddingBottom:4 }}>
            {multiConf.subs.map(sub => {
              const on = activeSub === sub;
              const col = multiConf.colors[sub] || "var(--c-gold)";
              return (
                <button key={sub} role="tab" aria-selected={on}
                  onClick={() => { setSubChamp(sub); setTab("drivers"); }}
                  style={{ display:"flex", alignItems:"center", gap:6, padding:"5px 12px", flexShrink:0,
                    background: on ? "var(--c-surface3)" : "transparent",
                    border: "1px solid", borderColor: on ? col : "var(--c-line)",
                    cursor:"pointer", fontSize:12,
                    fontWeight: on ? 700 : 500, color: on ? "var(--c-text)" : "var(--c-textDim)" }}>
                  <span style={{ fontSize:13 }}>{multiConf.flags[sub]}</span>
                  {sub}
                  {on && <span style={{ width:5, height:5, background:col, marginLeft:2 }} />}
                </button>
              );
            })}
          </div>
        )}

        {otraTemporada ? <div style={{ height:14 }} /> : <div role="tablist" style={{ display:"flex", gap:4, marginTop:14, overflowX:"auto",
          scrollbarWidth:"none", msOverflowStyle:"none" }}>
          {TABS.map(tb => {
            const on = tab===tb.id;
            return (
              <button key={tb.id} role="tab" aria-selected={on} onClick={()=>setTab(tb.id)}
                style={{ position:"relative", padding:"9px 4px", marginRight:14, flexShrink:0, whiteSpace:"nowrap",
                  background:"none", border:"none",
                  cursor:"pointer", fontSize:13, fontWeight:on?700:500,
                  color:on?"var(--c-text)":"var(--c-textDim)" }}>
                {tb.label}
                {on && <span style={{ position:"absolute", left:0, right:0, bottom:-1, height:2, background:"var(--c-gold)" }} />}
              </button>
            );
          })}
        </div>}
      </div>

      {otraTemporada && (
        <div style={{ flex:1, overflowY:"auto" }}>
          <OtraTemporada anio={anio} clave={claveTitulo} d={d} serieUI={series} compact={compact} t={t} />
        </div>
      )}
      {!otraTemporada && <>

      {/* Campeón proclamado. Va antes que la próxima carrera porque, cuando
          ocurre, es LA noticia de la temporada. Solo aparece si el título está
          matemáticamente decidido — ver data/titulo.js, que está construido
          para equivocarse siempre por el lado de callarse. */}
      <AvisoCampeon clave={claveTitulo} datos={d} t={t} />

      {/* Banner próxima carrera */}
      {nextRace && anio === TEMPORADA && tab !== "simulator" && (
        <div style={{ display:"flex", alignItems:"center", gap:12, padding:"9px 28px",
          borderBottom:"1px solid var(--c-line)", background:"rgba(242,202,80,.05)",
          borderLeft:"3px solid var(--c-gold)", flexShrink:0 }}>
          <span style={{ fontSize:16 }}>{nextRace.emoji}</span>
          <div style={{ flex:1, minWidth:0 }}>
            <div className="ms-truncate" style={{ fontSize:12, fontWeight:700 }}>{nextRace.name}</div>
            <div className="ms-truncate" style={{ fontSize:10, color:"var(--c-textDim)" }}>{nextRace.circuit}</div>
          </div>
          <div style={{ textAlign:"right", flexShrink:0 }}>
            <div className="ms-mono" style={{ fontSize:13, fontWeight:700, color:"var(--c-gold)" }}>
              {fmtCountdown(nextRace.ts, t("common.live"))}
            </div>
            {/* Con la temporada cerrada, la próxima carrera ya es de la siguiente:
                sumar una ronda decía «Ronda 7 de 6». */}
            {d.done < d.rounds && (
              <div className="ms-label" style={{ fontSize:8, color:"var(--c-textDim)" }}>
                {t("standings.roundOf", { round:d.done + 1, rounds:d.rounds })}
              </div>
            )}
          </div>
        </div>
      )}

      <div style={{ flex:1, overflowY:"auto" }}>
        {tab==="drivers" && live.status==="loading" && <LiveState kind="loading" t={t} />}
        {tab==="drivers" && liveOk && liveDrivers.length===0 && <LiveState kind="empty" t={t} />}
        {tab==="drivers" && live.status!=="loading" && !(liveOk && liveDrivers.length===0) && (d.cars
          ? <CarTable rows={d.cars} compact={compact} t={t} marca={marcaPilotos} />
          : <DriverTable rows={liveDrivers || d.drivers || []} compact={compact} t={t} marca={marcaPilotos} />)}
        {tab==="teams" && ((liveTeams || d.teams || []).length
          ? <TeamTable rows={liveTeams || d.teams || []} compact={compact} t={t} marca={marcaEquipos} />
          : <EstadoVacio icono="standings" titulo={t("standings.noTeamsTitulo")} detalle={t("standings.noTeamsDetalle")} />)}
        {tab==="evolution" && <Evolution data={CHAMPIONSHIP_HISTORY[KEY[series]]} t={t} />}
        {tab==="champions" && <History list={CHAMPIONS_HISTORY[KEY[series]]} seriesKey={KEY[series]} compact={compact} t={t} />}
        {tab==="simulator" && <Simulator d={d} series={series} seriesKey={KEY[series]} t={t} />}
      </div>
      </>}
    </section>
  );
}

// ── Insignia de estado de datos en vivo (cabecera) ───────────────────────────
const fmtTime = (ts, locale) => new Date(ts).toLocaleTimeString(locale, { hour:"2-digit", minute:"2-digit" });

// ── Aviso de campeón ────────────────────────────────────────────────────────
//  Aparece solo cuando el título está matemáticamente decidido. La decisión la
//  toma data/titulo.js; aquí únicamente se pinta.
//
//  Se muestran los DOS títulos —pilotos y equipos— porque se deciden por
//  separado y es normal que uno caiga semanas antes que el otro.
function AvisoCampeon({ clave, datos, t }) {
  const pilotos = estadoTitulo(clave, datos);
  const equipos = estadoTituloEquipos(clave, datos);
  // Las etiquetas se construyen igual que las pestañas de arriba, con
  // translateLabel: los datos las traen en español («Pilotos», «Coches») y
  // ese helper es quien las traduce. Usar t("standings.tabs.drivers") no vale
  // —esa clave no existe— y mezclar el dato crudo con una plantilla traducida
  // daba cosas como «PILOTOS CHAMPION».
  const etiquetaPilotos = datos.cars
    ? translateLabel(datos.carLabel || "Coches", t)
    : translateLabel(datos.driverLabel || "Pilotos", t);

  const hay = [
    pilotos.campeon && { quien: pilotos.campeon, etiqueta: etiquetaPilotos, esEquipo: false },
    equipos.campeon && { quien: equipos.campeon, etiqueta: t("standings.tabs.teams"), esEquipo: true },
  ].filter(Boolean);

  if (!hay.length) return null;

  // Si el título cayó con rondas por disputar, merece decirse: es la diferencia
  // entre «ganó la temporada» y «la sentenció antes de tiempo».
  const antesDeTiempo = pilotos.rondasRestantes > 0;

  return (
    <div style={{ padding:"14px 28px", background:"rgba(242,202,80,.10)",
      borderBottom:"1px solid var(--c-line)", display:"flex", flexWrap:"wrap",
      alignItems:"center", gap:"6px 20px" }}>
      <span aria-hidden="true" style={{ fontSize:22, lineHeight:1 }}>🏆</span>
      {hay.map(({ quien, etiqueta, esEquipo }) => (
        <div key={etiqueta} style={{ minWidth:0 }}>
          <div className="ms-label" style={{ fontSize:9, color:"var(--c-gold)", marginBottom:2 }}>
            {t("standings.titulo.campeon", { titulo: etiqueta })}
          </div>
          <div className="ms-truncate" style={{ fontSize:16, fontWeight:700,
            display:"flex", alignItems:"center", gap:7 }}>
            {!esEquipo && quien.flag && <Flag emoji={quien.flag} size={18} />}
            {/* Las filas por coche guardan el nombre en `team`. */}
            {quien.name || quien.team}
          </div>
        </div>
      ))}
      {antesDeTiempo && (
        <span style={{ fontSize:11, color:"var(--c-textDim)", flexBasis:"100%" }}>
          {pilotos.rondasRestantes === 1
            ? t("standings.titulo.conUnaRondaDeSobra")
            : t("standings.titulo.conRondasDeSobra", { rondas: pilotos.rondasRestantes })}
        </span>
      )}
    </div>
  );
}

function LiveBadge({ status, updatedAt, series, t }) {
  const locale = t("common.locale");
  const source = series === "F1" ? "JOLPICA F1" : "MOTOGP.COM";
  if (status === "ready") return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"3px 8px",
      background:"var(--c-red)", color:"#fff", fontSize:10, fontWeight:700, letterSpacing:".4px" }}>
      <span className="ms-pulse" style={{ width:5, height:5, background:"#fff" }} />
      {t("standings.live.ready")} · {source}{updatedAt ? ` · ${fmtTime(updatedAt, locale)}` : ""}
    </span>
  );
  if (status === "cached") return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"3px 8px",
      border:"1px solid var(--c-gold)", color:"var(--c-gold)", fontSize:10, fontWeight:700, letterSpacing:".4px" }}>
      {t("standings.live.cached")}{updatedAt ? ` · ${fmtTime(updatedAt, locale)}` : ""} · {t("standings.live.retrying")}
    </span>
  );
  if (status === "loading") return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"3px 8px",
      border:"1px solid var(--c-line)", color:"var(--c-textDim)", fontSize:10, fontWeight:700, letterSpacing:".4px" }}>
      {t("standings.live.updating")}
    </span>
  );
  if (status === "error") return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"3px 8px",
      border:"1px solid var(--c-red)", color:"var(--c-red)", fontSize:10, fontWeight:700, letterSpacing:".4px" }}>
      {t("standings.live.error")}
    </span>
  );
  return null;
}

// ── Estado de carga / vacío para la pestaña de pilotos en vivo ──────────────
function LiveState({ kind, t }) {
  const msg = kind === "loading" ? t("standings.live.loadingMsg") : t("standings.live.emptyMsg");
  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
      gap:10, padding:"48px 24px", color:"var(--c-textDim)" }}>
      {kind === "loading"
        ? <div className="ms-pulse" style={{ width:26, height:26, border:"2px solid var(--c-textMuted)", borderTopColor:"transparent", borderRadius:"50%" }} />
        : <Icon name="standings" size={24} style={{ color:"var(--c-textMuted)" }} />}
      <div style={{ fontSize:13 }}>{msg}</div>
    </div>
  );
}

// ── Movimiento (prev vs pos) ─────────────────────────────────────────────────
function Mov({ pos, prev }) {
  if (prev == null || prev === pos) return <span style={{ color:"var(--c-textMuted)", fontSize:11 }}>–</span>;
  const up = prev > pos;
  return <span style={{ color:up?"var(--c-green)":"var(--c-red)", fontSize:10, fontWeight:700 }}>{up?"▲":"▼"}{Math.abs(prev-pos)}</span>;
}

// ── Pilotos ──────────────────────────────────────────────────────────────────
// -- Marca del primero: lider o campeon --------------------------------------
//  El primero ya iba en dorado, pero el dorado no DICE nada: hay que saberse el
//  codigo de colores de la tabla para leerlo. Esto lo pone con palabras.
//
//  Cuando hay campeon se marca por NOMBRE y no por posicion, porque la tabla
//  puede venir de datos en vivo y no ser exactamente la que se uso para decidir
//  el titulo; si no coinciden, no se dice nada. Equivocarse aqui es peor que
//  callarse: seria proclamar un campeon que no lo es.
function MarcaTitulo({ marca, nombre, t }) {
  if (!marca) return null;
  const esCampeon = marca.tipo === "campeon";
  // En resistencia el campeón es la tripulación: «A / B / C», una fila cada uno.
  if (esCampeon && marca.nombre && marca.nombre !== nombre && !marca.nombre.split(" / ").includes(nombre)) return null;
  return (
    <span className="ms-label" title={esCampeon ? undefined : t("standings.titulo.chipLiderAyuda")}
      style={{ flexShrink:0, fontSize:8, padding:"2px 6px", whiteSpace:"nowrap",
        color:"var(--c-gold)",
        background:"color-mix(in srgb, var(--c-gold) 14%, transparent)",
        border:"1px solid color-mix(in srgb, var(--c-gold) 40%, transparent)" }}>
      {t(esCampeon ? "standings.titulo.chipCampeon" : "standings.titulo.chipLider")}
    </span>
  );
}

function DriverTable({ rows, compact = false, t, marca = null }) {
  const max = rows[0]?.pts || 1;
  const COLS = compact ? "28px 26px 1fr 52px" : "34px 30px 1fr 90px 44px 44px 64px";
  const headers = compact
    ? [t("standings.col.pos"),"",t("standings.col.driver"),t("standings.col.pts")]
    : [t("standings.col.pos"),"",t("standings.col.driver"),t("standings.col.team"),t("standings.col.wins"),t("standings.col.podiums"),t("standings.col.points")];
  const pad = compact ? "16px" : "28px";
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:COLS, gap:"0 10px", padding:`8px ${pad}`,
        borderBottom:"1px solid var(--c-line)" }}>
        {headers.map((h,i)=>(
          <span key={i} className="ms-label" style={{ fontSize:9, textAlign:(compact?i>=3:i>=4)?"right":"left" }}>{h}</span>
        ))}
      </div>
      {rows.map((r,i)=>{
        const p1 = r.pos===1;
        return (
          <div key={i} style={{ position:"relative", display:"grid", gridTemplateColumns:COLS, gap:"0 10px",
            alignItems:"center", padding:`11px ${pad}`, borderBottom:"1px solid var(--c-lineSoft)",
            background:p1?"rgba(242,202,80,.07)":i%2?"transparent":"var(--c-surface2)" }}>
            <span className="ms-mono" style={{ fontSize:14, fontWeight:700,
              color:p1?"var(--c-gold)":r.pos===2?"#c0c0c0":r.pos===3?"#cd7f32":"var(--c-textDim)" }}>{r.pos}</span>
            <Mov pos={r.pos} prev={r.prev} />
            <div style={{ minWidth:0 }}>
              <div className="ms-truncate" style={{ fontSize:13, fontWeight:600, display:"flex", alignItems:"center", gap:6 }}>
                <Flag emoji={r.flag} size={16} /><span className="ms-truncate">{r.name}</span>
                {p1 && <MarcaTitulo marca={marca} nombre={r.name} t={t} />}
              </div>
              {compact && <div className="ms-truncate" style={{ fontSize:10, color:"var(--c-textDim)", marginTop:1 }}>{r.team}</div>}
              <div style={{ marginTop:5, height:3, background:"var(--c-surface3)", maxWidth:220 }}>
                <div style={{ height:"100%", width:`${(r.pts/max)*100}%`, background:p1?"var(--c-gold)":"var(--c-textMuted)" }} />
              </div>
            </div>
            {!compact && <span className="ms-truncate" style={{ fontSize:12, color:"var(--c-textDim)" }}>{r.team}</span>}
            {!compact && <span className="ms-mono" style={{ fontSize:12, textAlign:"right", color: r.wins?"var(--c-gold)":"var(--c-textMuted)" }}>{r.wins}</span>}
            {!compact && <span className="ms-mono" style={{ fontSize:12, textAlign:"right", color:"var(--c-textDim)" }}>{r.podiums ?? "—"}</span>}
            <span className="ms-mono" style={{ fontSize:16, fontWeight:700, textAlign:"right",
              color: r.pts == null ? "var(--c-textMuted)" : p1 ? "var(--c-gold)" : "var(--c-text)" }}
              title={r.pts == null ? t("standings.noPtsTooltip") : undefined}>
              {r.pts ?? "—"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Coches (endurance — agrupado por número de coche) ───────────────────────
function CarTable({ rows, compact = false, t, marca = null }) {
  const max = rows[0]?.pts || 1;
  const COLS = compact ? "42px 1fr 52px" : "42px 1fr 44px 44px 64px";
  const headers = compact
    ? [t("standings.col.no"),t("standings.col.entry"),t("standings.col.pts")]
    : [t("standings.col.no"),t("standings.col.entry"),t("standings.col.wins"),t("standings.col.podiums"),t("standings.col.points")];
  const pad = compact ? "16px" : "28px";
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:COLS, gap:"0 10px",
        padding:`8px ${pad}`, borderBottom:"1px solid var(--c-line)" }}>
        {headers.map((h,i)=>(
          <span key={i} className="ms-label" style={{ fontSize:9, textAlign:i>=2?"right":"left" }}>{h}</span>
        ))}
      </div>
      {rows.map((r,i)=>{
        const p1 = r.pos===1;
        return (
          <div key={i} style={{ display:"grid", gridTemplateColumns:COLS, gap:"0 10px",
            alignItems:"center", padding:`12px ${pad}`, borderBottom:"1px solid var(--c-lineSoft)",
            background:p1?"rgba(242,202,80,.07)":i%2?"transparent":"var(--c-surface2)" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"center",
              width:36, height:36, background:r.color||"var(--c-surface3)", flexShrink:0,
              border:`2px solid ${p1?"var(--c-gold)":"var(--c-line)"}` }}>
              <span className="ms-mono" style={{ fontSize:12, fontWeight:800, color:"#fff",
                textShadow:"0 1px 2px rgba(0,0,0,.7)" }}>{r.no}</span>
            </div>
            <div style={{ minWidth:0 }}>
              <div className="ms-truncate" style={{ fontSize:13, fontWeight:600, display:"flex", alignItems:"center", gap:6 }}>
                <span className="ms-truncate">{r.team}</span>
                {p1 && <MarcaTitulo marca={marca} nombre={r.name || r.team} t={t} />}
              </div>
              {r.car && <div className="ms-truncate" style={{ fontSize:10, color:"var(--c-textDim)", marginTop:1 }}>{r.car}</div>}
              <div style={{ display:"flex", gap:"4px 10px", flexWrap:"wrap", marginTop:3 }}>
                {(r.drivers||[]).map((dr,di)=>(
                  <span key={di} style={{ display:"inline-flex", alignItems:"center", gap:4, fontSize:10,
                    color:"var(--c-textMuted)" }}><Flag emoji={dr.flag} size={12} />{dr.name}</span>
                ))}
              </div>
              <div style={{ marginTop:5, height:3, background:"var(--c-surface3)", maxWidth:280 }}>
                <div style={{ height:"100%", width:`${(r.pts/max)*100}%`,
                  background:p1?"var(--c-gold)":(r.color||"var(--c-textMuted)") }} />
              </div>
            </div>
            {!compact && <span className="ms-mono" style={{ fontSize:12, textAlign:"right", color:r.wins?"var(--c-gold)":"var(--c-textMuted)" }}>{r.wins}</span>}
            {!compact && <span className="ms-mono" style={{ fontSize:12, textAlign:"right", color:"var(--c-textDim)" }}>{r.podiums}</span>}
            <span className="ms-mono" style={{ fontSize:16, fontWeight:700, textAlign:"right",
              color:p1?"var(--c-gold)":"var(--c-text)" }}>{r.pts}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Equipos ──────────────────────────────────────────────────────────────────
function TeamTable({ rows, compact = false, t, marca = null }) {
  const max = rows[0]?.pts || 1;
  const COLS = compact ? "28px 26px 6px 1fr 52px" : "34px 30px 6px 1fr 48px 70px";
  const headers = compact
    ? [t("standings.col.pos"),"","",t("standings.col.team"),t("standings.col.pts")]
    : [t("standings.col.pos"),"","",t("standings.col.team"),t("standings.col.wins"),t("standings.col.points")];
  const pad = compact ? "16px" : "28px";
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:COLS, gap:"0 10px", padding:`8px ${pad}`,
        borderBottom:"1px solid var(--c-line)" }}>
        {headers.map((h,i)=>(
          <span key={i} className="ms-label" style={{ fontSize:9, textAlign:(compact?i>=4:i>=4)?"right":"left" }}>{h}</span>
        ))}
      </div>
      {rows.map((r,i)=>{
        const p1 = r.pos===1;
        return (
          <div key={i} style={{ display:"grid", gridTemplateColumns:COLS, gap:"0 10px", alignItems:"center",
            padding:`12px ${pad}`, borderBottom:"1px solid var(--c-lineSoft)",
            background:p1?"rgba(242,202,80,.07)":i%2?"transparent":"var(--c-surface2)" }}>
            <span className="ms-mono" style={{ fontSize:14, fontWeight:700,
              color:p1?"var(--c-gold)":"var(--c-textDim)" }}>{r.pos}</span>
            <Mov pos={r.pos} prev={r.prev} />
            <div style={{ width:6, height:24, background:r.color||"var(--c-textMuted)" }} />
            <div style={{ minWidth:0 }}>
              <div className="ms-truncate" style={{ fontSize:13, fontWeight:600, display:"flex", alignItems:"center", gap:6 }}>
                <Flag emoji={r.flag} size={16} /><span className="ms-truncate">{r.name}</span>
                {p1 && <MarcaTitulo marca={marca} nombre={r.name} t={t} />}
              </div>
              <div style={{ marginTop:5, height:3, background:"var(--c-surface3)", maxWidth:300 }}>
                <div style={{ height:"100%", width:`${(r.pts/max)*100}%`, background:r.color||"var(--c-textMuted)" }} />
              </div>
            </div>
            {!compact && <span className="ms-mono" style={{ fontSize:12, textAlign:"right", color:r.wins?"var(--c-gold)":"var(--c-textMuted)" }}>{r.wins}</span>}
            <span className="ms-mono" style={{ fontSize:16, fontWeight:700, textAlign:"right",
              color:p1?"var(--c-gold)":"var(--c-text)" }}>{r.pts}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Evolución (line chart SVG con tooltips) ──────────────────────────────────
// El SVG lleva `height` fijo y `preserveAspectRatio="none"`: si se dejara
// escalar solo con `width:100%`, en pantallas anchas crecería en proporción y
// se saldría del alto disponible (era el gráfico que aparecía cortado).
const CHART_H = 340;

// Techo del eje Y en cuatro tramos de valor redondo, para que las guías caigan
// en números legibles (0·70·140·210·280) en vez de 0·63·125·188·250.
function techoEje(max) {
  if (max <= 0) return 4;
  const tramo = max / 4;
  const u = Math.pow(10, Math.floor(Math.log10(tramo)));
  return Math.ceil(tramo / u) * u * 4;
}

function Evolution({ data, t }) {
  const [hover, setHover] = useState(null);
  if (!data?.topDrivers?.length) return <Bare msg={t("standings.evolution.empty")} />;

  const rounds = data.rounds;
  const W = Math.max(720, rounds.length * 62);
  const H = CHART_H;
  const L = 46, R = 96, TOP = 18, BOT = 34;   // R deja sitio a la etiqueta final
  const maxPts = techoEje(Math.max(...data.topDrivers.flatMap(d => d.pts)));
  const x = i => L + (rounds.length === 1 ? 0 : (i / (rounds.length - 1)) * (W - L - R));
  const y = v => H - BOT - (v / maxPts) * (H - TOP - BOT);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(maxPts * f));
  const hd = hover ? data.topDrivers[hover.di] : null;
  const nDec = data.topDrivers.some(d => d.pts.some(v => v % 1)) ? 1 : 0;
  const fmt = v => v.toFixed(nDec).replace(/\.0$/, "");
  // El líder marca el área sombreada: da referencia visual de la distancia.
  const lider = data.topDrivers[0];

  return (
    <div style={{ padding:"20px 24px 24px" }}>
      <div style={{ display:"flex", alignItems:"baseline", gap:12, flexWrap:"wrap", marginBottom:12 }}>
        <div className="ms-label">{t("standings.evolution.title")}</div>
        <div className="ms-mono" style={{ fontSize:10.5, color:"var(--c-textMuted)", marginLeft:"auto" }}>
          {rounds.length} {t("standings.evolution.roundsDone")}
        </div>
      </div>

      <div style={{ border:"1px solid var(--c-line)", background:"var(--c-surface)", overflowX:"auto" }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}
          preserveAspectRatio="none" role="img"
          aria-label={t("standings.evolution.title")}
          style={{ display:"block", minWidth:Math.min(W, 640) }}>
          <defs>
            <linearGradient id="msEvoFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={LINE[0]} stopOpacity="0.16" />
              <stop offset="100%" stopColor={LINE[0]} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Guías horizontales */}
          {yTicks.map((v, i) => (
            <g key={i}>
              <line x1={L} y1={y(v)} x2={W - R} y2={y(v)}
                stroke="var(--c-line)" strokeWidth="1"
                strokeDasharray={v === 0 ? "none" : "2,4"} opacity={v === 0 ? 1 : .55} />
              <text x={L - 8} y={y(v) + 3.5} fill="var(--c-textMuted)" fontSize="10"
                textAnchor="end" fontFamily="var(--font-mono)">{v}</text>
            </g>
          ))}

          {/* Franja vertical de la ronda señalada */}
          {hover && (
            <line x1={x(hover.i)} y1={TOP} x2={x(hover.i)} y2={H - BOT}
              stroke="var(--c-textMuted)" strokeWidth="1" strokeDasharray="2,3" opacity=".5" />
          )}

          {/* Área bajo el líder */}
          <path d={`M ${x(0)},${y(0)} ` + lider.pts.map((v, i) => `L ${x(i)},${y(v)}`).join(" ") +
            ` L ${x(lider.pts.length - 1)},${y(0)} Z`} fill="url(#msEvoFill)" />

          {/* Líneas */}
          {data.topDrivers.map((dr, di) => {
            const dim = hover && hover.di !== di;
            return (
              <polyline key={di} points={dr.pts.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
                fill="none" stroke={LINE[di % LINE.length]}
                strokeWidth={hover && hover.di === di ? 3 : 2}
                strokeLinejoin="round" strokeLinecap="round"
                opacity={dim ? .22 : 1} style={{ transition:"opacity .12s" }} />
            );
          })}

          {/* Puntos y zonas sensibles */}
          {data.topDrivers.map((dr, di) => dr.pts.map((v, i) => {
            const on = hover && hover.di === di && hover.i === i;
            return (
              <g key={di + "-" + i}>
                <circle cx={x(i)} cy={y(v)} r={on ? 4.5 : 2} fill={LINE[di % LINE.length]}
                  stroke={on ? "var(--c-surface)" : "none"} strokeWidth="1.5"
                  opacity={hover && hover.di !== di ? .22 : 1} />
                <circle cx={x(i)} cy={y(v)} r="11" fill="transparent" style={{ cursor:"pointer" }}
                  onMouseEnter={() => setHover({ di, i })} onMouseLeave={() => setHover(null)} />
              </g>
            );
          }))}

          {/* Nombre al final de cada línea, en vez de obligar a mirar la leyenda */}
          {data.topDrivers.map((dr, di) => (
            <text key={"lab" + di} x={x(dr.pts.length - 1) + 9} y={y(dr.pts[dr.pts.length - 1]) + 3.5}
              fill={LINE[di % LINE.length]} fontSize="11" fontWeight="700"
              opacity={hover && hover.di !== di ? .25 : 1}
              fontFamily="var(--font-body)">{dr.name}</text>
          ))}

          {/* Rondas */}
          {rounds.map((r, i) => (
            <text key={i} x={x(i)} y={H - 12} fontSize="9.5" textAnchor="middle"
              fill={hover && hover.i === i ? "var(--c-text)" : "var(--c-textDim)"}
              fontFamily="var(--font-mono)">{r}</text>
          ))}

          {/* Tooltip */}
          {hd && (() => {
            const px = x(hover.i), py = y(hd.pts[hover.i]);
            const bw = 138, bh = 40;
            const bx = px > W - R - bw - 20 ? px - bw - 12 : px + 12;
            const by = Math.min(H - BOT - bh, Math.max(TOP, py - bh / 2));
            return (
              <g pointerEvents="none">
                <rect x={bx} y={by} width={bw} height={bh} rx="2"
                  fill="var(--c-surface3)" stroke={LINE[hover.di % LINE.length]} strokeWidth="1" />
                <text x={bx + 10} y={by + 16} fill="var(--c-text)" fontSize="11.5" fontWeight="700"
                  fontFamily="var(--font-body)">{hd.name}</text>
                <text x={bx + 10} y={by + 30} fill="var(--c-textDim)" fontSize="10"
                  fontFamily="var(--font-mono)">
                  {rounds[hover.i]} · {fmt(hd.pts[hover.i])} pts
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Leyenda: posición, nombre, total y diferencia con el líder */}
      <div style={{ display:"flex", flexWrap:"wrap", gap:"6px 8px", marginTop:14 }}>
        {data.topDrivers.map((dr, di) => {
          const total = dr.pts[dr.pts.length - 1];
          const dif = total - lider.pts[lider.pts.length - 1];
          return (
            <button key={di} type="button"
              onMouseEnter={() => setHover({ di, i:dr.pts.length - 1 })}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover({ di, i:dr.pts.length - 1 })}
              onBlur={() => setHover(null)}
              style={{ display:"flex", alignItems:"center", gap:8, padding:"5px 10px",
                background:"var(--c-surface2)", border:"1px solid var(--c-line)",
                borderLeft:`3px solid ${LINE[di % LINE.length]}`, cursor:"default",
                color:"var(--c-text)", fontSize:12,
                opacity: hover && hover.di !== di ? .45 : 1, transition:"opacity .12s" }}>
              <span className="ms-mono" style={{ fontSize:10, color:"var(--c-textMuted)" }}>{di + 1}</span>
              <span style={{ fontWeight:600 }}>{dr.name}</span>
              <span className="ms-mono" style={{ fontWeight:700 }}>{fmt(total)}</span>
              {di > 0 && <span className="ms-mono" style={{ fontSize:10.5, color:"var(--c-textDim)" }}>{fmt(dif)}</span>}
            </button>
          );
        })}
      </div>

      {data.fuente && (
        <p style={{ margin:"14px 0 0", fontSize:10.5, color:"var(--c-textMuted)", lineHeight:1.6 }}>
          {t("standings.evolution.source", { source:data.fuente })}
        </p>
      )}
    </div>
  );
}

// ── Campeones ────────────────────────────────────────────────────────────────
// ── Histórico: palmarés por año + clasificación completa si está archivada ────
// El archivo de temporadas (seasonArchive.js) se carga bajo demanda: puede
// crecer mucho y no debe entrar en el chunk de Standings.
function useSeasonArchive(seriesKey, year) {
  const [state, setState] = useState({ status:"idle", season:null, years:[] });
  useEffect(() => {
    let cancelled = false;
    if (!seriesKey) return;
    setState(s => ({ ...s, status:"loading" }));
    import("../../data/seasonArchive.js")
      .then(mod => {
        if (cancelled) return;
        setState({
          status: "ready",
          years: mod.archivedYears(seriesKey),
          season: year ? mod.getArchivedSeason(seriesKey, year) : null,
        });
      })
      .catch(() => { if (!cancelled) setState({ status:"error", season:null, years:[] }); });
    return () => { cancelled = true; };
  }, [seriesKey, year]);
  return state;
}

function History({ list, seriesKey, compact, t }) {
  const [year, setYear] = useState(null);
  const archive = useSeasonArchive(seriesKey, year);

  useEffect(() => { setYear(null); }, [seriesKey]);

  if (!list?.length) return <Bare msg={t("standings.history.empty")} />;

  const champ = year ? list.find(c => c.y === year) : null;
  const season = archive.season;

  return (
    <div>
      {/* Selector de temporada */}
      <div role="tablist" aria-label={t("standings.history.seasonAria")}
        style={{ display:"flex", gap:6, padding:"14px 28px", overflowX:"auto",
          borderBottom:"1px solid var(--c-line)" }}>
        <button role="tab" aria-selected={year === null} onClick={() => setYear(null)}
          style={yearChip(year === null)}>{t("standings.history.honours")}</button>
        {list.map(c => (
          <button key={c.y} role="tab" aria-selected={year === c.y} onClick={() => setYear(c.y)}
            style={yearChip(year === c.y)}>
            {c.y}
            {archive.years.includes(c.y) &&
              <span style={{ width:4, height:4, marginLeft:5, background:"var(--c-green)",
                display:"inline-block", verticalAlign:"middle" }} />}
          </button>
        ))}
      </div>

      {year === null ? (
        <div style={{ padding:"8px 0" }}>
          {list.map((c,i)=>(
            <button key={i} onClick={() => setYear(c.y)}
              style={{ display:"flex", alignItems:"center", gap:14, padding:"13px 28px", width:"100%",
                textAlign:"left", border:"none", borderBottom:"1px solid var(--c-lineSoft)", cursor:"pointer",
                color:"var(--c-text)", background:i%2?"transparent":"var(--c-surface2)" }}>
              <span className="ms-display" style={{ fontSize:22, fontWeight:700, color:"var(--c-gold)", width:64 }}>{c.y}</span>
              <Icon name="standings" size={16} style={{ color:"var(--c-textMuted)" }} />
              <div style={{ flex:1, minWidth:0 }}>
                <div className="ms-truncate" style={{ fontSize:14, fontWeight:600, display:"flex", alignItems:"center", gap:6 }}>
                  <Flag emoji={c.n} size={16} />{c.d}
                </div>
                <div className="ms-truncate" style={{ fontSize:12, color:"var(--c-textDim)" }}>{c.t}</div>
              </div>
              {c.w != null && <span className="ms-mono" style={{ fontSize:12, color:"var(--c-textDim)" }}>{c.w} {t("standings.history.winsAbbr")}</span>}
            </button>
          ))}
        </div>
      ) : (
        <>
          {champ && (
            <div style={{ display:"flex", alignItems:"center", gap:14, padding:"18px 28px",
              background:"rgba(242,202,80,.08)", borderBottom:"1px solid var(--c-line)" }}>
              <span className="ms-display" style={{ fontSize:30, fontWeight:700, color:"var(--c-gold)", fontStyle:"italic" }}>
                {champ.y}
              </span>
              <div style={{ flex:1, minWidth:0 }}>
                <div className="ms-label" style={{ fontSize:9, marginBottom:3 }}>{t("standings.history.champion")}</div>
                <div className="ms-truncate" style={{ fontSize:16, fontWeight:700, display:"flex", alignItems:"center", gap:7 }}>
                  <Flag emoji={champ.n} size={18} />{champ.d}
                </div>
                <div className="ms-truncate" style={{ fontSize:12, color:"var(--c-textDim)", marginTop:2 }}>{champ.t}</div>
              </div>
              {champ.w != null && (
                <div style={{ textAlign:"right" }}>
                  <div className="ms-mono" style={{ fontSize:22, fontWeight:700 }}>{champ.w}</div>
                  <div className="ms-label" style={{ fontSize:8, marginTop:2 }}>{t("standings.history.victories")}</div>
                </div>
              )}
            </div>
          )}

          {archive.status === "loading" ? (
            <div style={{ padding:"30px 0", textAlign:"center", color:"var(--c-textDim)", fontSize:13 }}>
              {t("standings.history.loadingSeason")}
            </div>
          ) : season ? (
            <>
              <div className="ms-label" style={{ padding:"16px 28px 6px", fontSize:10 }}>
                {t("standings.history.finalStandings", { year })}{season.rounds ? t("standings.history.roundsSuffix", { n:season.rounds }) : ""}
              </div>
              <DriverTable rows={season.drivers} compact={compact} t={t} />
              {season.teams?.length > 0 && (
                <>
                  <div className="ms-label" style={{ padding:"22px 28px 6px", fontSize:10 }}>{t("standings.history.teamsHeader", { year })}</div>
                  <TeamTable rows={season.teams} compact={compact} t={t} />
                </>
              )}
              {season.source && (
                <div style={{ padding:"14px 28px 20px", fontSize:11, color:"var(--c-textMuted)" }}>
                  {t("standings.history.source", { source:season.source })}
                </div>
              )}
            </>
          ) : (
            <div style={{ padding:"28px", textAlign:"center", color:"var(--c-textDim)", fontSize:13, lineHeight:1.7 }}>
              {t("standings.history.notArchived", { year })}<br />
              {t("standings.history.onlyChampion")}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Otra temporada: la anterior archivada o la siguiente a cero ─────────────
function OtraTemporada({ anio, clave, d, serieUI, compact, t }) {
  const pasada = anio < TEMPORADA;
  const archivo = useSeasonArchive(pasada ? clave : null, pasada ? anio : null);
  const siguiente = useMemo(
    () => (pasada ? null : tablaSiguiente(clave, d, { porCoches: !!d?.cars, serieUI })),
    [pasada, clave, d, serieUI]);

  if (pasada) {
    if (archivo.status !== "ready") {
      return (
        <div style={{ padding:"30px 0", textAlign:"center", color:"var(--c-textDim)", fontSize:13 }}>
          {archivo.status === "error" ? t("standings.temporada.errorArchivo") : t("standings.history.loadingSeason")}
        </div>
      );
    }
    const season = archivo.season;
    if (!season) {
      return <EstadoVacio icono="standings" titulo={t("standings.temporada.sinArchivoTitulo", { anio })}
        detalle={t("standings.temporada.sinArchivoDetalle")} />;
    }
    return (
      <>
        <div className="ms-label" style={{ padding:"16px 28px 6px", fontSize:10 }}>
          {t("standings.history.finalStandings", { year:anio })}{season.rounds ? t("standings.history.roundsSuffix", { n:season.rounds }) : ""}
        </div>
        <DriverTable rows={season.drivers} compact={compact} t={t} marca={{ tipo:"campeon" }} />
        {season.teams?.length > 0 && (
          <>
            <div className="ms-label" style={{ padding:"22px 28px 6px", fontSize:10 }}>{t("standings.history.teamsHeader", { year:anio })}</div>
            <TeamTable rows={season.teams} compact={compact} t={t} marca={{ tipo:"campeon" }} />
          </>
        )}
        {season.source && (
          <div style={{ padding:"14px 28px 20px", fontSize:11, color:"var(--c-textMuted)" }}>
            {t("standings.history.source", { source:season.source })}
          </div>
        )}
      </>
    );
  }

  if (!siguiente) {
    return <EstadoVacio icono="standings" titulo={t("standings.temporada.sinParrillaTitulo", { anio })}
      detalle={t("standings.temporada.sinParrillaDetalle")} />;
  }
  const filas = siguiente.cars || siguiente.drivers;
  const pilotos = siguiente.cars ? siguiente.cars.reduce((n, c) => n + c.drivers.length, 0) : filas.length;
  return (
    <>
      <div style={{ padding:"14px 28px 10px", borderBottom:"1px solid var(--c-line)", background:"rgba(242,202,80,.05)",
        borderLeft:"3px solid var(--c-gold)" }}>
        <div style={{ fontSize:13, fontWeight:700 }}>
          {t("standings.temporada.parrilla", { anio })} · {t("standings.temporada.pilotos", { n:pilotos })}
          {siguiente.rounds ? t("standings.history.roundsSuffix", { n:siguiente.rounds }) : ""}
        </div>
        <div style={{ fontSize:11, color:"var(--c-textDim)", marginTop:3, lineHeight:1.5 }}>
          {t("standings.temporada.aCero")}
        </div>
      </div>
      {siguiente.cars
        ? <CarTable rows={siguiente.cars} compact={compact} t={t} />
        : <DriverTable rows={siguiente.drivers} compact={compact} t={t} />}
      {siguiente.teams.length > 0 && (
        <>
          <div className="ms-label" style={{ padding:"22px 28px 6px", fontSize:10 }}>{t("standings.history.teamsHeader", { year:anio })}</div>
          <TeamTable rows={siguiente.teams} compact={compact} t={t} />
        </>
      )}
      <div style={{ padding:"14px 28px 20px", fontSize:11, color:"var(--c-textMuted)" }}>
        {t("standings.history.source", { source:`Wikipedia — «${siguiente.pagina}» (CC BY-SA 4.0)` })}
      </div>
    </>
  );
}

const yearChip = (on) => ({
  padding:"5px 12px", fontSize:12, fontWeight:on?700:500, whiteSpace:"nowrap", flexShrink:0,
  background:on?"var(--c-surface3)":"transparent", border:"1px solid",
  borderColor:on?"var(--c-gold)":"var(--c-line)",
  color:on?"var(--c-text)":"var(--c-textDim)", cursor:"pointer",
});

// ── Simulador de puntos ───────────────────────────────────────────────────────
function Simulator({ d, seriesKey, t }) {
  const pts = PTS_TABLE[seriesKey] || defaultPts;
  const remaining = d.rounds - d.done;
  const racesToShow = Math.min(remaining, 6);
  // Los drivers de STANDINGS_DATA no traen `code` — se usa el nombre como
  // identificador (antes esto renderizaba "undefined" en selectores y filas)
  const top = useMemo(() =>
    (d.drivers || []).slice(0, 8).map(dr => ({ ...dr, code: dr.code || dr.name })),
  [d]);

  // picks[raceIdx] = identificador del ganador (o "")
  const [picks, setPicks] = useState(() => Array(racesToShow).fill(""));

  const simDrivers = useMemo(() => {
    return top.map(dr => {
      const bonus = picks.reduce((acc, winner) => acc + (winner === dr.code ? pts[0] : 0), 0);
      return { ...dr, simPts: dr.pts + bonus, bonus };
    }).sort((a, b) => b.simPts - a.simPts).map((dr, i) => ({ ...dr, simPos: i + 1 }));
  }, [top, picks, pts]);

  const maxPts = Math.max(...simDrivers.map(dr => dr.simPts), 1);
  const leader = simDrivers[0];
  const maxStillAvailable = pts[0] * remaining;

  if (!top.length) return (
    <div style={{ padding:"40px 0", textAlign:"center", color:"var(--c-textDim)", fontSize:13 }}>
      {t("standings.sim.notAvailable")}
    </div>
  );

  return (
    <div style={{ padding:"20px 28px" }}>
      <div style={{ display:"flex", alignItems:"baseline", gap:12, marginBottom:20, flexWrap:"wrap" }}>
        <div className="ms-label" style={{ fontSize:11 }}>
          {t("standings.sim.remaining", { remaining, max:maxStillAvailable })}
        </div>
        <button onClick={() => setPicks(Array(racesToShow).fill(""))}
          style={{ background:"none", border:"1px solid var(--c-line)", padding:"3px 10px", cursor:"pointer",
            fontSize:11, color:"var(--c-textDim)" }}>
          {t("standings.sim.reset")}
        </button>
      </div>

      {/* Selectores de ganador por carrera */}
      <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:24 }}>
        {Array.from({ length: racesToShow }).map((_, ri) => (
          <div key={ri} style={{ flex:"1 1 130px", minWidth:120 }}>
            <div className="ms-label" style={{ fontSize:8, marginBottom:4 }}>{t("standings.sim.race", { n:d.done + ri + 1 })}</div>
            <select value={picks[ri]} onChange={e => setPicks(prev => { const n=[...prev]; n[ri]=e.target.value; return n; })}
              style={{ width:"100%", padding:"6px 8px", background:"var(--c-surface2)", border:"1px solid var(--c-line)",
                color:"var(--c-text)", fontSize:12, cursor:"pointer" }}>
              <option value="">{t("standings.sim.pickWinner")}</option>
              {top.map(dr => (
                <option key={dr.code} value={dr.code}>{dr.code} ({dr.pts} pts)</option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {/* Standings simulados */}
      <div className="ms-label" style={{ marginBottom:8 }}>{t("standings.sim.projected")}</div>
      <div>
        {simDrivers.map((dr, i) => {
          const isWinner = picks.some(p => p === dr.code);
          const gap = i === 0 ? 0 : leader.simPts - dr.simPts;
          const couldCatch = gap <= maxStillAvailable;
          const champion = i === 0 && picks.filter(Boolean).length > 0;
          return (
            <div key={dr.code} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px",
              marginBottom:4, background: champion && i===0 ? "rgba(242,202,80,.12)" : i%2===0?"var(--c-surface2)":"transparent",
              border:"1px solid", borderColor: champion && i===0 ? "var(--c-gold)" : "var(--c-lineSoft)" }}>
              <span className="ms-mono" style={{ width:24, textAlign:"right", fontSize:14, fontWeight:700,
                color: i===0?"var(--c-gold)":i===1?"#c0c0c0":i===2?"#cd7f32":"var(--c-textDim)" }}>
                {dr.simPos}
              </span>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <span style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:13, fontWeight:600 }}>
                    <Flag emoji={dr.flag} size={15} />{dr.code}</span>
                  {isWinner && <span style={{ fontSize:9, fontWeight:700, padding:"1px 5px",
                    background:"var(--c-goldSurface)", color:"var(--c-onGold)" }}>+{pts[0]}</span>}
                  {!couldCatch && i > 0 && <span className="ms-label" style={{ fontSize:8, color:"var(--c-textMuted)" }}>{t("standings.sim.eliminated")}</span>}
                </div>
                <div style={{ marginTop:4, height:3, background:"var(--c-surface3)" }}>
                  <div style={{ height:"100%", width:`${(dr.simPts/maxPts)*100}%`,
                    background: i===0?"var(--c-gold)":LINE[i%LINE.length] }} />
                </div>
              </div>
              <div style={{ textAlign:"right", flexShrink:0 }}>
                <div className="ms-mono" style={{ fontSize:15, fontWeight:700,
                  color: i===0?"var(--c-gold)":"var(--c-text)" }}>{dr.simPts}</div>
                {i > 0 && <div className="ms-mono" style={{ fontSize:10, color:"var(--c-textDim)" }}>-{gap}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Bare({ series, msg, t }) {
  return (
    <div style={{ height:"100%", display:"flex", flexDirection:"column", alignItems:"center",
      justifyContent:"center", gap:12, color:"var(--c-textDim)", padding:24, textAlign:"center" }}>
      <div style={{ width:50, height:50, border:"1px solid var(--c-line)", display:"flex",
        alignItems:"center", justifyContent:"center" }}><Icon name="standings" size={24} /></div>
      <div style={{ fontSize:14, maxWidth:320 }}>{msg || t("standings.bare.noData", { series })}</div>
    </div>
  );
}
