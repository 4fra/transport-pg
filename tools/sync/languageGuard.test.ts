import { describe, expect, it } from "vitest";
import { checkPolishLanguage } from "./languageGuard.js";

describe("checkPolishLanguage", () => {
  it("passes valid Polish quiz, flashcards, problem set, mindmap, CSV, and HTML", () => {
    const quiz = JSON.stringify({
      schemaVersion: 1,
      title: "Dynamika i zasady Newtona — quiz kontrolny",
      topic: "dynamika",
      questions: [
        {
          id: "q1",
          prompt: "Oblicz przyspieszenie dla $F = 10\\text{ N}$ i $m = 2\\text{ kg}$.",
          options: ["$5\\text{ m/s}^2$", "$20\\text{ m/s}^2$"],
          correctIndex: 0,
          explanation: "Z II zasady Newtona $a = F / m = 5\\text{ m/s}^2$.",
        },
      ],
    });
    const flashcards = JSON.stringify({
      schemaVersion: 1,
      title: "Podstawy logistyki — EOQ i ABC-XYZ",
      topic: "logistyka",
      cards: [{ front: "Co oznacza skrót DWT i LDT w transporcie wodnym?", back: "Nośność całkowita i masa statku pustego." }],
    });
    const problems = JSON.stringify({
      schemaVersion: 1,
      id: "uklad-fe-fe3c",
      title: "Układ Fe–Fe3C",
      topic: "nom",
      problems: [
        {
          id: "p1",
          difficulty: 1,
          statementMd: "Dla stali $0{,}77\\%\\text{ C}$ podaj nazwę struktury w $727^\\circ\\text{C}$.",
          hints: ["Punkt eutektoidalny."],
          solutionStepsMd: ["W temperaturze $727^\\circ\\text{C}$ powstaje perlit."],
          answerMd: "Perlit",
          verificationPy: "assert True  # source comment ignored",
        },
      ],
    });
    const mindmap = JSON.stringify({
      name: "Logistyka S1",
      children: [{ name: "MRP i zapasy EOQ" }, { name: "Kody UIC, SGN, SGU" }],
    });
    const csv = "Nazwa,Wzór,Uwaga\nEOQ,sqrt(2DK/H),Optymalna wielkość partii w logistyce\n";
    const html = `<!doctype html><html lang="pl"><head><title>Kinematyka — symulator</title><style>body{background:#0a101d;color:#e5e7eb}</style></head><body><h1>Kinematyka i rzuty</h1><p>Prędkość chwilowa jest pochodną położenia po czasie.</p><script>const x = true; function run() { return x; }</script></body></html>`;

    expect(checkPolishLanguage("quiz.json", quiz)).toEqual([]);
    expect(checkPolishLanguage("flashcards.json", flashcards)).toEqual([]);
    expect(checkPolishLanguage("problems.json", problems)).toEqual([]);
    expect(checkPolishLanguage("mindmap.json", mindmap)).toEqual([]);
    expect(checkPolishLanguage("wzory.csv", csv)).toEqual([]);
    expect(checkPolishLanguage("report.html", html)).toEqual([]);
  });

  it("rejects English quiz, English title, mixed PL/EN quiz, and single EN word leak", () => {
    const enQuiz = JSON.stringify({
      title: "Logic Quiz",
      questions: [
        {
          id: "q1",
          prompt: "In propositional logic, which of the following expressions is equivalent to $\\neg(p \\implies q)$?",
          options: ["$p \\land \\neg q$", "$p \\lor q$"],
          correctIndex: 0,
          explanation: "De Morgan's law applies.",
        },
      ],
    });
    const enTitle = JSON.stringify({
      title: "Mathematics Flashcards",
      cards: [{ front: "Czym jest zdanie logiczne?", back: "Wyrażeniem o wartości 1 albo 0." }],
    });
    const mixed = JSON.stringify({
      title: "Dynamika — quiz kontrolny",
      questions: [
        {
          id: "q1",
          prompt: "Siła wypadkowa jest równa iloczynowi masy i przyspieszenia.",
          options: ["Tak", "Nie"],
          correctIndex: 0,
          explanation: "To II zasada Newtona.",
        },
        {
          id: "q2",
          prompt: "Jak zmieni się przyspieszenie, jeżeli siła wypadkowa acting na ciało wzrośnie?",
          options: ["Wzrośnie", "Zmaleje"],
          correctIndex: 0,
          explanation: "Z II zasady Newtona.",
        },
      ],
    });
    expect(checkPolishLanguage("q.json", enQuiz).length).toBeGreaterThan(0);
    expect(checkPolishLanguage("fc.json", enTitle).length).toBeGreaterThan(0);
    expect(checkPolishLanguage("mix.json", mixed).some((f) => f.excerpt.includes("acting"))).toBe(true);
  });

  it("rejects English CSV headers and English HTML prose", () => {
    const badCsv = "Nazwa,Wzór,Wyprowadzenie (Inferred),Source\nEOQ,x,Uwaga,1\n";
    const badHtml = `<!doctype html><html><head><title>Kinematics Simulator</title></head><body><h1>Circular Motion</h1><p>A particle moves along a circular path starting from rest with constant angular acceleration.</p></body></html>`;
    expect(checkPolishLanguage("wzory.csv", badCsv).length).toBeGreaterThan(0);
    expect(checkPolishLanguage("r.html", badHtml).length).toBeGreaterThan(0);
  });
});
