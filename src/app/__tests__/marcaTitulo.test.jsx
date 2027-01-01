// @vitest-environment jsdom
// ════════════════════════════════════════════════════════════════════════════
//  El primero de la tabla, dicho con palabras
//
//  La fila de cabeza ya iba en dorado, pero el dorado no DICE nada: había que
//  conocer el código de colores para leerlo. Ahora lleva «Líder del
//  campeonato» mientras la temporada corre y «Campeón» cuando el título está
//  matemáticamente decidido.
//
//  Lo que de verdad hay que proteger es lo contrario: que NO diga «Campeón»
//  donde no toca. Proclamar un campeón que no lo es es peor que no decir nada.
// ════════════════════════════════════════════════════════════════════════════
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { I18nProvider } from "../../i18n/index.jsx";
import Standings from "../screens/Standings.jsx";
import { STANDINGS_DATA } from "../../data/standings.js";
import { SUB_STANDINGS_DATA } from "../../data/subChampionships.js";
import { estadoTitulo } from "../../data/titulo.js";
import { TEMPORADA_DATOS_MANUALES } from "../../data/temporadaDeDatos.js";
import { TEMPORADA } from "../../config/temporada.js";
import { UPCOMING_RACES, normRaceSeries } from "../../data/calendar.js";

afterEach(cleanup);

// jsdom no trae matchMedia y la pantalla lo usa para el modo compacto. Se
// responde siempre que no, que es la vista de escritorio.
window.matchMedia = window.matchMedia || ((query) => ({
  matches: false, media: query,
  addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
}));

// La vista completa (con la marca de campeón) es la del año de los datos de
// la tabla; entre temporadas, la de la que se acaba de cerrar.
const pintar = (serie, anio = TEMPORADA_DATOS_MANUALES) => {
  const r = render(<I18nProvider><Standings series={serie} /></I18nProvider>);
  if (anio) fireEvent.click(screen.getByRole("tab", { name: String(anio) }));
  return r;
};

describe("campeonato decidido", () => {
  it("Fórmula E, con la temporada acabada, proclama campeón", () => {
    // 17 de 17 rondas y ventaja.
    expect(estadoTitulo("formula_e", STANDINGS_DATA.formula_e).campeon).toBeTruthy();
    pintar("FormulaE");
    expect(screen.getAllByText("Campeón").length).toBeGreaterThan(0);
    expect(screen.queryByText("Líder del campeonato")).toBeNull();
  });
});

describe("campeonato por coches", () => {
  it("el aviso de campeón nombra al equipo, no solo su bandera", () => {
    // Las clases de ELMS no traen `name`: el aviso salía con la bandera sola.
    const { campeon } = estadoTitulo("elms_lmp2", SUB_STANDINGS_DATA.elms_lmp2);
    expect(campeon?.team).toBeTruthy();
    pintar("ELMS");
    const aviso = screen.getByText(/Campeón de Coches LMP2/i).parentElement;
    expect(aviso.textContent).toContain(campeon.team);
  });
});

describe("temporada cerrada", () => {
  it("oculta la próxima carrera al ver una temporada terminada", () => {
    const next = UPCOMING_RACES
      .filter((r) => normRaceSeries(r.series) === "WEC" && r.ts > Date.now() - 3600000)
      .sort((a, b) => a.ts - b.ts)[0];
    expect(next, "hace falta una carrera WEC futura para esta regresión").toBeTruthy();
    pintar("WEC", TEMPORADA_DATOS_MANUALES);
    expect(screen.queryByText(next.name)).toBeNull();
  });

  it("no cuenta una ronda más allá de la última", () => {
    // La próxima carrera de Asian LMS ya es de la temporada siguiente.
    pintar("AsianLMS");
    expect(screen.queryByText(/ronda 7 de 6/i)).toBeNull();
  });
});

describe("campeonato sin tabla de equipos", () => {
  it("lo explica en vez de enseñar una tabla vacía", () => {
    pintar("F4");
    fireEvent.click(screen.getByRole("tab", { name: /Francia/ }));
    fireEvent.click(screen.getByRole("tab", { name: "Equipos" }));
    expect(screen.getByText("Sin clasificación de equipos")).toBeTruthy();
  });
});

describe("campeonato abierto", () => {
  it("la marca dice lo mismo que el cálculo, también cuando acabe la temporada", () => {
    // Estos datos cambian cada semana y F1 terminará proclamando campeón: lo
    // que se fija es que la pantalla no contradiga al cálculo, cuyas reglas
    // están probadas con datos de ejemplo en titulo.test.js.
    const e = estadoTitulo("f1", STANDINGS_DATA.f1);
    pintar("F1");
    if (e.campeon) {
      expect(screen.getAllByText("Campeón").length).toBeGreaterThan(0);
      expect(screen.queryByText("Líder del campeonato")).toBeNull();
    } else {
      expect(screen.getAllByText("Líder del campeonato").length).toBeGreaterThan(0);
      expect(screen.queryByText("Campeón")).toBeNull();
    }
  });
});

describe("series donde la pregunta no aplica", () => {
  it("NASCAR no marca nada: el título se decide por playoffs", () => {
    // Sumar puntos no dice quién va ganando en un formato de playoffs, así que
    // marcar al primero de la tabla regular sería engañoso.
    expect(estadoTitulo("nascar", STANDINGS_DATA.nascar).aplica).toBe(false);
    pintar("NASCAR");
    expect(screen.queryByText("Líder del campeonato")).toBeNull();
    expect(screen.queryByText("Campeón")).toBeNull();
  });
});
