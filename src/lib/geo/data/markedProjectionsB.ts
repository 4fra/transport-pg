import type { GeoConstruction } from "../types.js";

export const MARKED_PROJECTIONS_B: GeoConstruction[] = [
  {
    id: "cech-przebicie-prostej",
    family: "marked-projections",
    familyLabel: "Rzuty cechowane",
    tier: "S",
    title: "Punkt przebicia prostej g z płaszczyzną α (pomocnicza ε) i widoczność",
    estMin: 15,
    givenSummary: "Płaszczyzna α (warstwice 2', 3', 4') oraz prosta g' ze stopniami 2', 3', 4'.",
    moveZero: {
      prompt: "Jaką konstrukcję robisz jako pierwszą, aby znaleźć przebicie prostej g z płaszczyzną α?",
      options: [
        "Przez stopnie prostej g' prowadzisz dowolne równoległe warstwice pomocniczej płaszczyzny ε",
        "Rysujesz okrąg o promieniu równym długości g'",
        "Szukasz środka odcinka między 2' i 4'",
      ],
      correctIndex: 0,
      why: "Płaszczyzna pomocnicza ε zawiera prostą g. Przecięcie ε z α daje krawędź k', a tam gdzie k' przecina g', leży punkt przebicia P'.",
    },
    steps: [
      {
        title: "Dane startowe",
        action: "Narysuj warstwice płaszczyzny α (2', 3', 4') oraz ukośną prostą g' ze stopniami 3' i 4'.",
        tool: "Linia ciągła cienka",
        primitives: [
          { kind: "line", x1: 110, y1: 310, x2: 460, y2: 310, style: "thin", label: "2'_α", lx: 466, ly: 314 },
          { kind: "line", x1: 110, y1: 210, x2: 460, y2: 210, style: "thin", label: "3'_α", lx: 466, ly: 214 },
          { kind: "line", x1: 110, y1: 110, x2: 460, y2: 110, style: "thin", label: "4'_α", lx: 466, ly: 114 },
          { kind: "line", x1: 140, y1: 120, x2: 430, y2: 270, style: "bold", label: "g'", lx: 434, ly: 274 },
          { kind: "pt", x: 185, y: 143, label: "4'", dx: -10, dy: -10 },
          { kind: "pt", x: 340, y: 223, label: "3'", dx: -2, dy: 18 },
        ],
      },
      {
        title: "Pomocnicza płaszczyzna ε przez g'",
        action: "Przez stopnie 3' i 4' prostej g' poprowadź dwie dowolne równoległe proste (np. pionowe) jako warstwice 3'_ε i 4'_ε.",
        tool: "Ekierka, linie cienkie pomocnicze",
        primitives: [
          { kind: "line", x1: 185, y1: 75, x2: 185, y2: 260, style: "aux", label: "4'_ε", lx: 162, ly: 72 },
          { kind: "line", x1: 340, y1: 75, x2: 340, y2: 260, style: "aux", label: "3'_ε", lx: 318, ly: 72 },
        ],
      },
      {
        title: "Krawędź k' i punkt przebicia P'",
        action: "Połącz (4'_α x 4'_ε) z (3'_α x 3'_ε), otrzymując krawędź k'. Jej przecięcie z prostą g' to szukany punkt przebicia P'.",
        tool: "Linijka, dokładny punkt P'",
        pitfall: "Nie pomyl poziomu 3'_α z 4'_α przy zaznaczaniu przecięć!",
        primitives: [
          { kind: "pt", x: 185, y: 110, label: "I", dx: 6, dy: -6 },
          { kind: "pt", x: 340, y: 210, label: "II", dx: 6, dy: -6 },
          { kind: "line", x1: 185, y1: 110, x2: 340, y2: 210, style: "thin", label: "k'", lx: 245, ly: 142 },
          { kind: "pt", x: 295, y: 181, label: "P'", dx: 8, dy: -4 },
        ],
      },
      {
        title: "Widoczność prostej g względem α",
        action: "Sprawdź w punkcie 3'_g: prosta ma cechę 3, a leży pod warstwicą 3'_α => fragment na prawo od P' jest pod płaszczyzną (kreskowy), a na lewo nad nią (ciągły).",
        tool: "Ołówek HB/B",
        primitives: [
          { kind: "line", x1: 140, y1: 120, x2: 295, y2: 181, style: "bold" },
          { kind: "line", x1: 295, y1: 181, x2: 430, y2: 270, style: "dashed" },
          { kind: "note", x: 110, y: 360, text: "Widoczność: nad α ciągła gruba, pod α kreskowa (zmiana w P')" },
        ],
      },
    ],
  },
  {
    id: "cech-stozek-spadku",
    family: "marked-projections",
    familyLabel: "Rzuty cechowane",
    tier: "S",
    title: "Trójkąt modułowy (j, m_a, μ_α): płaszczyzna o kącie φ przez prostą (stożek spadku)",
    estMin: 18,
    givenSummary: "Prosta d' (stopnie 3', 4'), jednostka j oraz zadane nachylenie płaszczyzny φ = 45°.",
    moveZero: {
      prompt: "Co wykreślasz cyrklem w punkcie 4' prostej d', aby poprowadzić przez nią płaszczyznę o module μ_α?",
      options: [
        "Okrąg o promieniu μ_α i styczną do niego z sąsiedniego stopnia 3'",
        "Prostopadłą do prostej d'",
        "Kwadrat o boku równym j",
      ],
      correctIndex: 0,
      why: "Okrąg o promieniu μ_α jest rzutem poziomicy stożka spadku o środku w 4'. Styczna poprowadzona z 3' wyznacza warstwicę 3'_α płaszczyzny stycznej do stożka.",
    },
    steps: [
      {
        title: "Trójkąt modułowy: wyznaczenie μ_α",
        action: "Narysuj przyprostokątną pionową równą j oraz kąt φ przy podstawie. Odcinek poziomy jest modułem płaszczyzny μ_α (dla 45° zachodzi μ_α = j).",
        tool: "Ekierka 45°, cyrkiel",
        pitfall: "Zawsze sprawdź warunek wykonalności: m_d >= μ_α (prosta musi być łagodniejsza niż płaszczyzna).",
        primitives: [
          { kind: "poly", pts: [[70, 290], [160, 290], [160, 200]], style: "bold" },
          { kind: "rightAngle", x: 160, y: 290, angleDeg: 180 },
          { kind: "note", x: 170, y: 250, text: "j" },
          { kind: "note", x: 105, y: 310, text: "μ_α" },
          { kind: "note", x: 86, y: 278, text: "φ", muted: true },
        ],
      },
      {
        title: "Dane startowe prostej d'",
        action: "Zaznacz rzut prostej d' ze stopniami całkowitymi 3' oraz 4' (w odstępie m_d >= μ_α).",
        tool: "Linia ciągła gruba",
        primitives: [
          { kind: "line", x1: 270, y1: 220, x2: 530, y2: 220, style: "bold", label: "d'", lx: 536, ly: 224 },
          { kind: "pt", x: 310, y: 220, label: "3'", dx: -8, dy: 20 },
          { kind: "pt", x: 465, y: 220, label: "4'", dx: 6, dy: 20 },
        ],
      },
      {
        title: "Okrąg stożka spadku w 4'",
        action: "Wbij cyrkiel w stopień 4' i narysuj okrąg o promieniu równym modułowi μ_α.",
        tool: "Cyrkiel, linia cienka pomocnicza",
        primitives: [
          { kind: "arc", cx: 465, cy: 220, r: 90, style: "aux", markCenter: true },
          { kind: "note", x: 472, y: 120, text: "r = μ_α", muted: true },
        ],
      },
      {
        title: "Styczna z punktu 3' = warstwica 3'_α",
        action: "Poprowadź prostą z punktu 3' styczną do okręgu (dwa możliwe rozwiązania: γ i δ po obu stronach d'). Przez 4' narysuj równoległą 4'_α oraz podwójną linię spadu l'_α.",
        tool: "Linijka + ekierki",
        pitfall: "Jeśli promień μ_α jest większy niż długość odcinka 3'4', styczna nie istnieje (brak rozwiązania).",
        primitives: [
          { kind: "line", x1: 280, y1: 242, x2: 520, y2: 68, style: "bold", label: "3'_γ", lx: 524, ly: 72 },
          { kind: "line", x1: 410, y1: 260, x2: 590, y2: 129, style: "thin", label: "4'_γ", lx: 592, ly: 132 },
          { kind: "line", x1: 465, y1: 220, x2: 412, y2: 147, style: "slope", label: "l'_γ", lx: 382, ly: 162 },
          { kind: "rightAngle", x: 412, y: 147, angleDeg: 55 },
        ],
      },
    ],
  },
  {
    id: "cech-klad-plaszczyzny",
    family: "marked-projections",
    familyLabel: "Rzuty cechowane",
    tier: "S",
    title: "Kład płaszczyzny w rzucie cechowanym (^x i ^o): kwadrat i powrót do rzutu",
    estMin: 20,
    givenSummary: "Płaszczyzna α (warstwice 6', 7', linia spadu l'_α), punkt A' na 6' oraz jednostka j.",
    moveZero: {
      prompt: "Co odmierzasz w kładzie bocznym (indeks ^x), aby dostać rzeczywistą odległość d0 między warstwicami?",
      options: [
        "Średnią arytmetyczną z j i μ_α",
        "Przeciwprostokątną trójkąta o przyprostokątnych μ_α oraz j",
        "Podwójną wartość modułu μ_α",
      ],
      correctIndex: 1,
      why: "Na warstwicy 7' odkładasz jednostkę j prostopadle do l'_α. Przeciwprostokątna łącząca 6' z 7^x to prawdziwa odległość d0 między sąsiednimi warstwicami w przestrzeni.",
    },
    steps: [
      {
        title: "Dane startowe",
        action: "Narysuj warstwice 6'_α, 7'_α, podwójną linię spadu l'_α i punkt A' leżący na osi obrotu 6'_α.",
        tool: "Linia ciągła cienka",
        primitives: [
          { kind: "line", x1: 80, y1: 270, x2: 520, y2: 270, style: "bold", label: "6'_α (oś)", lx: 524, ly: 274 },
          { kind: "line", x1: 80, y1: 205, x2: 520, y2: 205, style: "thin", label: "7'_α", lx: 524, ly: 209 },
          { kind: "line", x1: 310, y1: 165, x2: 310, y2: 295, style: "slope", label: "l'_α", lx: 318, ly: 292 },
          { kind: "pt", x: 185, y: 270, label: "A'=A^o", dx: -24, dy: 20 },
        ],
      },
      {
        title: "Kład boczny (^x): wyznaczenie d0",
        action: "Na warstwicy 7'_α odłóż jednostkę j = 65 w bok od l'_α, dostając 7^x. Odcinek 6'-7^x ma długość rzeczywistą d0.",
        tool: "Ekierka + cyrkiel",
        primitives: [
          { kind: "line", x1: 310, y1: 205, x2: 375, y2: 205, style: "aux" },
          { kind: "rightAngle", x: 310, y: 205, angleDeg: -90 },
          { kind: "pt", x: 375, y: 205, label: "7^x", dx: 8, dy: 4 },
          { kind: "line", x1: 310, y1: 270, x2: 375, y2: 205, style: "bold", label: "d0", lx: 348, ly: 248 },
          { kind: "note", x: 334, y: 196, text: "j", muted: true },
        ],
      },
      {
        title: "Obrót warstwicy 7' do kładu 7^o",
        action: "Wbij cyrkiel w 6' na l'_α i przenieś łukiem odległość d0 w górę na l'_α, otrzymując warstwicę 7^o_α.",
        tool: "Cyrkiel, linia cienka",
        pitfall: "Warstwice po kładzie są dalej równoległe do osi obrotu 6'_α, tylko leżą szerzej (odstęp d0 > μ_α).",
        primitives: [
          { kind: "arc", cx: 310, cy: 270, r: 92, a1: -98, a2: -40, style: "aux" },
          { kind: "line", x1: 80, y1: 178, x2: 520, y2: 178, style: "thin", label: "7^o_α", lx: 524, ly: 182 },
        ],
      },
      {
        title: "Kwadrat w wielkości rzeczywistej i powrót",
        action: "W kładzie narysuj kwadrat A^o B^o C^o D^o (tu B^o na 7^o_α). Następnie wróć odnoszącymi prostopadłymi do osi 6'_α, zachowując równoległość boków.",
        tool: "Ekierka, ołówek HB/B",
        pitfall: "Na osi obrotu 6'_α punkt jest stały (A' = A^o).",
        primitives: [
          { kind: "poly", pts: [[185, 270], [235, 178], [143, 128], [93, 220]], style: "fill" },
          { kind: "pt", x: 235, y: 178, label: "B^o", dx: 6, dy: -6 },
          { kind: "pt", x: 143, y: 128, label: "C^o", dx: -10, dy: -8 },
          { kind: "pt", x: 93, y: 220, label: "D^o", dx: -26, dy: 4 },
          { kind: "line", x1: 235, y1: 178, x2: 235, y2: 205, style: "thin" },
          { kind: "pt", x: 235, y: 205, label: "B'", dx: 6, dy: 14 },
        ],
      },
    ],
  },
];
