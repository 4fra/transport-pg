import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface SubjectSourceConfig {
  slug: string;
  title: string;
  driveFolderId: string | null;
  notebookId: string;
}

export interface LocalSourcesConfig {
  semester: string;
  subjects: SubjectSourceConfig[];
}

export interface StudioArtifact {
  id: string;
  title?: string | null;
  type: string;
  status: string;
}

export function loadSourcesConfig(): LocalSourcesConfig {
  const cfgPath =
    process.env.TRANSPORT_PG_SOURCES ??
    path.join(os.homedir(), ".config", "transport-pg", "sources.json");
  if (!fs.existsSync(cfgPath)) {
    throw new Error(`Missing local sources config: ${cfgPath}`);
  }
  return JSON.parse(fs.readFileSync(cfgPath, "utf8")) as LocalSourcesConfig;
}

function nlmBin(): string {
  return process.env.NLM_BIN ?? path.join(os.homedir(), ".local", "bin", "nlm");
}

function nlmEnv(): NodeJS.ProcessEnv {
  return { ...process.env, NOTEBOOKLM_HL: "pl" };
}

export function listStudioArtifacts(notebookId: string): StudioArtifact[] {
  const res = spawnSync(nlmBin(), ["studio", "status", notebookId, "--json"], {
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 4 * 1024 * 1024,
    env: nlmEnv(),
  });
  if (res.status !== 0) {
    throw new Error(res.stderr.trim() || `nlm studio status failed (${res.status})`);
  }
  return JSON.parse(res.stdout) as StudioArtifact[];
}

export function downloadStudioFile(notebookId: string, artifactId: string, outPath: string): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = spawnSync(
    nlmBin(),
    ["download", "file", notebookId, "--id", artifactId, "--output", outPath],
    { encoding: "utf8", timeout: 120_000, env: nlmEnv() },
  );
  if (res.status !== 0) {
    throw new Error(res.stderr.trim() || `nlm download file failed (${res.status})`);
  }
}

export function downloadStudioSite(notebookId: string, artifactId: string, outPath: string): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = spawnSync(
    nlmBin(),
    ["download", "site", notebookId, "--id", artifactId, "--output", outPath],
    { encoding: "utf8", timeout: 120_000, env: nlmEnv() },
  );
  if (res.status !== 0 || !fs.existsSync(outPath)) {
    downloadStudioFile(notebookId, artifactId, outPath);
  }
}

export function downloadStudioQuiz(notebookId: string, artifactId: string, outPath: string): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = spawnSync(
    nlmBin(),
    ["download", "quiz", notebookId, "--id", artifactId, "--format", "json", "--output", outPath],
    { encoding: "utf8", timeout: 120_000, env: nlmEnv() },
  );
  if (res.status !== 0) {
    throw new Error(res.stderr.trim() || `nlm download quiz failed (${res.status})`);
  }
}

export function downloadStudioFlashcards(notebookId: string, artifactId: string, outPath: string): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = spawnSync(
    nlmBin(),
    ["download", "flashcards", notebookId, "--id", artifactId, "--format", "json", "--output", outPath],
    { encoding: "utf8", timeout: 120_000, env: nlmEnv() },
  );
  if (res.status !== 0) {
    throw new Error(res.stderr.trim() || `nlm download flashcards failed (${res.status})`);
  }
}

export function downloadStudioMindMap(notebookId: string, artifactId: string, outPath: string): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = spawnSync(
    nlmBin(),
    ["download", "mind-map", notebookId, "--id", artifactId, "--output", outPath],
    { encoding: "utf8", timeout: 120_000, env: nlmEnv() },
  );
  if (res.status !== 0) {
    throw new Error(res.stderr.trim() || `nlm download mind-map failed (${res.status})`);
  }
}

export function downloadStudioDataTable(notebookId: string, artifactId: string, outPath: string): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = spawnSync(
    nlmBin(),
    ["download", "data-table", notebookId, "--id", artifactId, "--output", outPath],
    { encoding: "utf8", timeout: 120_000, env: nlmEnv() },
  );
  if (res.status !== 0) {
    throw new Error(res.stderr.trim() || `nlm download data-table failed (${res.status})`);
  }
}

export function downloadStudioAudio(notebookId: string, artifactId: string, outPath: string): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = spawnSync(
    nlmBin(),
    ["download", "audio", notebookId, "--id", artifactId, "--output", outPath],
    { encoding: "utf8", timeout: 300_000, env: nlmEnv() },
  );
  if (res.status !== 0) {
    throw new Error(res.stderr.trim() || `nlm download audio failed (${res.status})`);
  }
}
