import katex from "katex";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderInlineFormatting(escapedText: string): string {
  return escapedText
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(
      /(^|[\s(„"'])\*([A-Za-zĄąĆćĘęŁłŃńÓóŚśŹźŻż][^*\n]*?[A-Za-zĄąĆćĘęŁłŃńÓóŚśŹźŻż0-9])\*([\s).,;:!?"”]|$)/g,
      "$1<em>$2</em>$3",
    )
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

export function renderRichText(input: string): string {
  const blocks: string[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    const blockStart = input.indexOf("$$", cursor);
    const inlineStart = input.indexOf("$", cursor);

    let nextIdx = -1;
    let isBlock = false;
    if (blockStart >= 0 && (inlineStart < 0 || blockStart <= inlineStart)) {
      nextIdx = blockStart;
      isBlock = true;
    } else if (inlineStart >= 0) {
      nextIdx = inlineStart;
      isBlock = false;
    }

    if (nextIdx < 0) {
      blocks.push(renderInlineFormatting(escapeHtml(input.slice(cursor))));
      break;
    }

    if (nextIdx > cursor) {
      // Handle escaped \$
      if (input[nextIdx - 1] === "\\") {
        blocks.push(renderInlineFormatting(escapeHtml(input.slice(cursor, nextIdx - 1))));
        blocks.push("$");
        cursor = nextIdx + 1;
        continue;
      }
      blocks.push(renderInlineFormatting(escapeHtml(input.slice(cursor, nextIdx))));
    }

    const delim = isBlock ? "$$" : "$";
    const closeIdx = input.indexOf(delim, nextIdx + delim.length);
    if (closeIdx < 0) {
      blocks.push(escapeHtml(input.slice(nextIdx)));
      break;
    }

    const tex = input.slice(nextIdx + delim.length, closeIdx).trim();
    const html = katex.renderToString(tex, {
      displayMode: isBlock,
      throwOnError: false,
      strict: false,
    });
    blocks.push(isBlock ? `<div class="math-block">${html}</div>` : html);
    cursor = closeIdx + delim.length;
  }

  return blocks.join("").replace(/\n/g, "<br>");
}

const RAW_LATEX_RE =
  /\\(?:frac|sqrt|left|right|vec|text|Delta|alpha|beta|gamma|omega|varphi|lambda|mu|pi|sin|cos|tan|cdot|pm|le|ge|neq|approx|infty|sum|lim)|_\{|\^\{/;

export function renderTableCell(cell: string, isFormulaCol: boolean): string {
  const trimmed = cell.trim();
  if (!trimmed) return "";
  if (trimmed.includes("$")) return renderRichText(trimmed);
  if (isFormulaCol && RAW_LATEX_RE.test(trimmed)) {
    return katex.renderToString(trimmed, {
      displayMode: false,
      throwOnError: false,
      strict: false,
    });
  }
  return renderRichText(trimmed);
}
