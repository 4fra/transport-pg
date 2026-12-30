import type { GeoConstruction } from "../types.js";

export const MARKED_PROJECTIONS_A: GeoConstruction[] = [
  {
    id: "cech-plan-rownolegla",
    family: "marked-projections",
    familyLabel: "Rzuty cechowane",
    tier: "S",
    title: "Plan warstwicowy α = ABC (tw. Talesa) i płaszczyzna równoległa przez S'(21)",
    estMin: 14,
    givenSummary: "Punkty A'(12), B'(15), C'(14) oraz osobny punkt S'(21).",
    moveZero: {
      prompt: "W którą stronę kierujesz grot strzałki na podwójnej linii spadu l'_α?",
      options: [
        "W stronę wyższych cech (od 12 do 15)",
        "W stronę malejących cech (od 15 w stronę 12)",
        "Zawsze w górę kartki",
      ],
      correctIndex: 1,
      why: "Linia spadu pokazuje kierunek spływania wody po płaszczyźnie, więc grot strzałki zawsze wskazuje malejące cechy wysokościowe.",
    },
    steps: [
      {
        title: "Dane startowe",
        action: "Zaznacz rzuty punktów A'(12), B'(15), C'(14) oraz punkt S'(21).",
        tool: "Ołówek cienki, dokładne opisy cech",
        primitives: [
          { kind: "pt", x: 100, y: 270, label: "A'(12)", dx: -44, dy: 16 },
          { kind: "pt", x: 280, y: 120, label: "B'(15)", dx: 8, dy: -6 },
          { kind: "pt", x: 255, y: 265, label: "C'(14)", dx: 8, dy: 14 },
          { kind: "pt", x: 480, y: 155, label: "S'(21)", dx: 8, dy: -6 },
        ],
      },
      {
        title: "Podział odcinka A'B' z tw. Talesa",
        action: "Różnica cech 15 - 12 = 3. Od A' poprowadź pomocniczą prostą, odłóż 3 równe odcinki i przenieś równoległe, dostając stopnie 13' i 14'.",
        tool: "Cyrkiel + dwie ekierki",
        pitfall: "Dzielisz na tyle części, ile wynosi różnica cech całkowitych (tu 3, nie 4).",
        primitives: [
          { kind: "line", x1: 100, y1: 270, x2: 280, y2: 120, style: "thin" },
          { kind: "line", x1: 100, y1: 270, x2: 220, y2: 340, style: "aux" },
          { kind: "line", x1: 140, y1: 293, x2: 160, y2: 220, style: "aux" },
          { kind: "line", x1: 180, y1: 316, x2: 220, y2: 170, style: "aux" },
          { kind: "pt", x: 160, y: 220, label: "13'", dx: -24, dy: -6 },
          { kind: "pt", x: 220, y: 170, label: "14'", dx: -24, dy: -6 },
        ],
      },
      {
        title: "Warstwice 12'_α do 15'_α i podwójna linia spadu l'_α",
        action: "Połącz 14' na A'B' z C'(14) (to warstwica 14'_α). Przez 12', 13', 15' poprowadź równoległe oraz prostopadłą podwójną linię spadu ze strzałką w dół (od 15 do 12).",
        tool: "Dwie ekierki + linia podwójna",
        pitfall: "Błąd klasyczny: strzałka skierowana w stronę wyższej cechy (15).",
        primitives: [
          { kind: "line", x1: 220, y1: 170, x2: 275, y2: 320, style: "thin", label: "14'_α", lx: 278, ly: 325 },
          { kind: "line", x1: 160, y1: 220, x2: 215, y2: 370, style: "thin", label: "13'_α", lx: 218, ly: 372 },
          { kind: "line", x1: 100, y1: 270, x2: 145, y2: 390, style: "thin", label: "12'_α", lx: 148, ly: 392 },
          { kind: "line", x1: 280, y1: 120, x2: 335, y2: 270, style: "thin", label: "15'_α", lx: 338, ly: 275 },
          { kind: "line", x1: 315, y1: 145, x2: 145, y2: 207, style: "slope", label: "l'_α", lx: 192, ly: 174 },
          { kind: "rightAngle", x: 241, y: 172, angleDeg: 110 },
        ],
      },
      {
        title: "Płaszczyzna β równoległa przez S'(21)",
        action: "Przez S'(21) poprowadź warstwicę 21'_β równoległą do warstwic α. Przenieś cyrklem moduł μ_α po linii spadu l'_β (ten sam zwrot strzałki) i narysuj 20'_β i 22'_β.",
        tool: "Cyrkiel (przeniesienie modułu μ_α) + ekierki",
        pitfall: "Nie rysuj pojedynczej ukośnej kreski! W rzucie cechowanym płaszczyzna = warstwice + podwójna linia spadu.",
        primitives: [
          { kind: "line", x1: 445, y1: 60, x2: 530, y2: 290, style: "thin", label: "21'_β", lx: 534, ly: 292 },
          { kind: "line", x1: 385, y1: 82, x2: 470, y2: 312, style: "thin", label: "20'_β", lx: 472, ly: 316 },
          { kind: "line", x1: 505, y1: 38, x2: 590, y2: 268, style: "thin", label: "22'_β", lx: 592, ly: 272 },
          { kind: "line", x1: 575, y1: 170, x2: 410, y2: 230, style: "slope", label: "l'_β", lx: 472, ly: 248 },
        ],
      },
    ],
  },
  {
    id: "cech-krawedz-trojkaty",
    family: "marked-projections",
    familyLabel: "Rzuty cechowane",
    tier: "S",
    title: "Krawędź przecięcia dwóch trójkątów (warstwice jednoimienne) i widoczność",
    estMin: 14,
    givenSummary: "Trójkąt A'(14)B'(10)C'(10) oraz trójkąt M'(10)N'(13)O'(12).",
    moveZero: {
      prompt: "Które przecięcia warstwic łączysz, aby wyznaczyć krawędź przecięcia obu płaszczyzn?",
      options: [
        "Dowolne dwa przecięcia najbliższe środkowi rysunku",
        "Wyłącznie przecięcia warstwic o TEJ SAMEJ cesze (np. 10' z 10' i 12' z 12')",
        "Najwyższą warstwicę pierwszego trójkąta z najniższą drugiego",
      ],
      correctIndex: 1,
      why: "Krawędź k leży jednocześnie na obu płaszczyznach, więc jej punkty całkowite muszą mieć tę samą wysokość (cechę) na obu planach warstwicowych.",
    },
    steps: [
      {
        title: "Dane startowe",
        action: "Wykreśl rzuty trójkątów ABC oraz MNO wraz z ich cechami.",
        tool: "Ołówek HB, linia ciągła gruba",
        primitives: [
          { kind: "poly", pts: [[90, 260], [290, 320], [210, 100]], style: "bold" },
          { kind: "pt", x: 210, y: 100, label: "A'(14)", dx: 8, dy: 2 },
          { kind: "pt", x: 90, y: 260, label: "B'(10)", dx: -44, dy: 16 },
          { kind: "pt", x: 290, y: 320, label: "C'(10)", dx: 8, dy: 14 },
          { kind: "poly", pts: [[250, 270], [450, 120], [480, 285]], style: "bold" },
          { kind: "pt", x: 250, y: 270, label: "M'(10)", dx: -48, dy: 2 },
          { kind: "pt", x: 450, y: 120, label: "N'(13)", dx: 8, dy: 0 },
          { kind: "pt", x: 480, y: 285, label: "O'(12)", dx: 8, dy: 14 },
        ],
      },
      {
        title: "Warstwice trójkąta ABC (poziomy 10', 12')",
        action: "Bok B'(10)C'(10) jest już warstwicą 10'. Równolegle do niej wykreśl warstwicę 12' (środek boków AB i AC).",
        tool: "Linijka + ekierki",
        primitives: [
          { kind: "line", x1: 70, y1: 254, x2: 330, y2: 332, style: "thin", label: "10'_α", lx: 334, ly: 336 },
          { kind: "line", x1: 110, y1: 174, x2: 345, y2: 244, style: "thin", label: "12'_α", lx: 348, ly: 248 },
        ],
      },
      {
        title: "Warstwice trójkąta MNO (poziomy 10', 12')",
        action: "Podziel M'(10)N'(13) na 3 części. Połącz 12' na MN z O'(12) i narysuj równoległą warstwicę 10' przez M'(10).",
        tool: "Cyrkiel + ekierki",
        primitives: [
          { kind: "line", x1: 200, y1: 310, x2: 430, y2: 185, style: "thin", label: "10'_β", lx: 200, ly: 325 },
          { kind: "line", x1: 285, y1: 132, x2: 510, y2: 295, style: "thin", label: "12'_β", lx: 512, ly: 300 },
        ],
      },
      {
        title: "Krawędź k' i zasada widoczności",
        action: "Połącz punkt (10'_α x 10'_β) z punktem (12'_α x 12'_β). Pogrub tylko część wspólną. Przy skrzyżowaniu boków ten wyżej (większa cecha) jest widoczny.",
        tool: "Ołówek miękki HB/B",
        pitfall: "Nie zostawiaj całej krawędzi k' grubej poza obrysem wspólnego obszaru trójkątów.",
        primitives: [
          { kind: "pt", x: 242, y: 306, label: "10'", dx: -16, dy: 16 },
          { kind: "pt", x: 308, y: 184, label: "12'", dx: 6, dy: -6 },
          { kind: "line", x1: 242, y1: 306, x2: 308, y2: 184, style: "thin" },
          { kind: "line", x1: 256, y1: 280, x2: 294, y2: 210, style: "bold", label: "k'", lx: 298, ly: 222 },
          { kind: "note", x: 330, y: 365, text: "Test widoczności: wyższa cecha w punkcie skrzyżowania = ciągła" },
        ],
      },
    ],
  },
];
