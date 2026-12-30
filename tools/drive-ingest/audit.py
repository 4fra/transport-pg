#!/usr/bin/env python3
"""Read-only audit of public Google Drive subject folders against NotebookLM notebooks."""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".bmp", ".tif", ".tiff"}
SUPPORTED_DOC_EXTS = {".pdf", ".txt", ".md", ".csv", ".docx", ".pptx"}
ARCHIVE_EXTS = {".zip", ".rar", ".7z", ".tar", ".gz"}
OUTDATED_YEAR_RE = re.compile(r"\b(201[5-9]|202[0-3])\b")
OUTDATED_KW_RE = re.compile(r"(projekt|projekty|stare|archiwum|sprawozdani[ae]|lab)", re.I)

ENTRY_RE = re.compile(
    r'id="entry-([^"]+)"[^>]*>.*?<a[^>]+href="([^"]+)"[^>]*>.*?class="flip-entry-title">([^<]+)<',
    re.S,
)


def fetch_folder_entries(folder_id: str, delay_s: float = 0.2) -> list[dict[str, str]]:
    url = f"https://drive.google.com/embeddedfolderview?id={folder_id}#list"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        body = resp.read().decode("utf-8", errors="ignore")
    if delay_s > 0:
        time.sleep(delay_s)

    entries: list[dict[str, str]] = []
    for entry_id, href, raw_title in ENTRY_RE.findall(body):
        title = html.unescape(raw_title).strip()
        is_folder = "/drive/folders/" in href or "folders/" in href
        entries.append(
            {
                "id": entry_id,
                "name": title,
                "kind": "folder" if is_folder else "file",
                "href": html.unescape(href),
            }
        )
    return entries


def crawl_folder(
    folder_id: str,
    rel_path: str = "",
    depth: int = 0,
    max_depth: int = 5,
    delay_s: float = 0.2,
) -> tuple[list[dict[str, str]], list[str]]:
    if depth > max_depth:
        return [], [f"Max depth reached at `{rel_path or '/'}`"]

    files: list[dict[str, str]] = []
    notes: list[str] = []
    try:
        entries = fetch_folder_entries(folder_id, delay_s=delay_s)
    except Exception as exc:  # noqa: BLE001
        return [], [f"Failed to list `{rel_path or '/'}` ({folder_id}): {exc}"]

    for item in entries:
        child_path = f"{rel_path}/{item['name']}" if rel_path else item["name"]
        if item["kind"] == "folder":
            sub_files, sub_notes = crawl_folder(
                item["id"], child_path, depth + 1, max_depth, delay_s
            )
            files.extend(sub_files)
            notes.extend(sub_notes)
        else:
            files.append(
                {
                    "id": item["id"],
                    "name": item["name"],
                    "path": child_path,
                    "folder": rel_path or "/",
                    "ext": Path(item["name"]).suffix.lower(),
                }
            )
    return files, notes


def list_notebook_sources(notebook_id: str | None) -> tuple[int, set[str], str | None]:
    if not notebook_id:
        return 0, set(), None
    nlm_bin = os.environ.get("NLM_BIN", str(Path.home() / ".local/bin/nlm"))
    try:
        res = subprocess.run(
            [nlm_bin, "source", "list", notebook_id, "--json"],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        if res.returncode != 0:
            return 0, set(), res.stderr.strip()[:200] or f"exit {res.returncode}"
        data = json.loads(res.stdout)
        titles = {str(item.get("title", "")).strip().lower() for item in data}
        return len(data), titles, None
    except Exception as exc:  # noqa: BLE001
        return 0, set(), str(exc)


def flag_file(entry: dict[str, str], existing_titles: set[str]) -> list[str]:
    flags: list[str] = []
    name = entry["name"]
    path = entry["path"]
    ext = entry["ext"]
    stem_norm = Path(name).stem.lower()
    if name.lower() in existing_titles or stem_norm in existing_titles:
        flags.append("duplicate")
    if OUTDATED_YEAR_RE.search(path):
        flags.append("old-year")
    if OUTDATED_KW_RE.search(path):
        flags.append("check-outdated")
    if ext in ARCHIVE_EXTS:
        flags.append("archive")
    elif ext in IMAGE_EXTS:
        flags.append("image")
    elif ext not in SUPPORTED_DOC_EXTS:
        flags.append("unsupported-ext")
    return flags


def estimate_added_sources(files: list[dict[str, Any]]) -> tuple[int, list[str]]:
    by_folder: dict[str, list[dict[str, Any]]] = {}
    for f in files:
        if "duplicate" in f["flags"]:
            continue
        by_folder.setdefault(f["folder"], []).append(f)

    added = 0
    merged_folders: list[str] = []
    for folder, items in sorted(by_folder.items()):
        docs = [i for i in items if i["ext"] in SUPPORTED_DOC_EXTS]
        imgs = [i for i in items if i["ext"] in IMAGE_EXTS]
        added += len(docs)
        if imgs:
            added += 1
            merged_folders.append(f"`{folder}` ({len(imgs)} images -> 1 PDF)")
    return added, merged_folders


def render_report(results: list[dict[str, Any]], limit: int) -> str:
    lines = [
        "---",
        "tags: [transport-pg, drive-audit, notebooklm]",
        "---",
        "",
        "# Transport PG — Read-Only Google Drive Audit",
        "",
        "> Strictly read-only report generated outside the public Git repository. Nothing has been uploaded to NotebookLM.",
        "",
        "## Summary",
        "",
        f"| Subject | Drive files | Current NLM | Est. +new (JPG->PDF) | Projected / {limit} | Flagged |",
        "| :--- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in results:
        projected = r["nlm_count"] + r["est_added"]
        warn = " OVER" if projected > limit else ""
        lines.append(
            f"| {r['title']} (`{r['slug']}`) | {len(r['files'])} | {r['nlm_count']} | "
            f"+{r['est_added']} | {projected}/{limit}{warn} | {r['flagged_count']} |"
        )

    for r in results:
        lines.extend(["", f"## {r['title']} (`{r['slug']}`)", ""])
        if not r["drive_id"]:
            lines.append("- No Google Drive folder mapped for this subject.")
            continue
        if r["nlm_error"]:
            lines.append(f"- NLM source list error: `{r['nlm_error']}`")
        if r["notes"]:
            for note in r["notes"]:
                lines.append(f"- Crawl note: {note}")
        if r["merged_folders"]:
            lines.append("- Image folders that would merge into 1 PDF:")
            for mf in r["merged_folders"]:
                lines.append(f"  - {mf}")
        lines.extend(["", "| Path | Ext | Flags |", "| :--- | :--- | :--- |"])
        for f in sorted(r["files"], key=lambda x: x["path"].lower()):
            flag_str = ", ".join(f["flags"]) if f["flags"] else "ok"
            lines.append(f"| `{f['path']}` | `{f['ext'] or 'none'}` | {flag_str} |")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only Google Drive vs NotebookLM audit.")
    parser.add_argument(
        "--config",
        type=Path,
        default=Path.home() / ".config/transport-pg/sources.json",
    )
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--max-depth", type=int, default=5)
    parser.add_argument("--delay", type=float, default=0.2)
    args = parser.parse_args()

    cfg = json.loads(args.config.read_text(encoding="utf-8"))
    limit = int(cfg.get("notebookSourceLimit", 300))
    results: list[dict[str, Any]] = []

    for subj in cfg.get("subjects", []):
        drive_id = subj.get("driveFolderId")
        nlm_count, existing_titles, nlm_error = list_notebook_sources(subj.get("notebookId"))
        files: list[dict[str, Any]] = []
        notes: list[str] = []
        if drive_id:
            raw_files, notes = crawl_folder(
                drive_id, max_depth=args.max_depth, delay_s=args.delay
            )
            for item in raw_files:
                item["flags"] = flag_file(item, existing_titles)
                files.append(item)
        est_added, merged_folders = estimate_added_sources(files)
        flagged_count = sum(
            1 for f in files if any(fl in {"old-year", "check-outdated", "archive", "unsupported-ext"} for fl in f["flags"])
        )
        results.append(
            {
                "slug": subj["slug"],
                "title": subj["title"],
                "drive_id": drive_id,
                "nlm_count": nlm_count,
                "nlm_error": nlm_error,
                "files": files,
                "notes": notes,
                "est_added": est_added,
                "merged_folders": merged_folders,
                "flagged_count": flagged_count,
            }
        )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(render_report(results, limit), encoding="utf-8")
    print(f"Wrote audit report to {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
