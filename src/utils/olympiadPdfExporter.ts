import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { PureProseSegment } from '../components/MathMarkdown';
import {
  type ContestExportPacket,
  type ExportLanguage,
  type ExportableProblemInput,
  OLYMPIAD_PRINT_CSS,
  buildContestCoverHtml,
  buildPrintIframeHtml,
  buildSampleTableHtml,
  buildSingleProblemHeaderHtml,
  escapeHtml,
  formatExamDate,
  formatPageFooter,
  isKeepWithNextTag,
  resolveProblemIoPair,
  resolveStatementPrintBlocks,
  sanitizePdfFilename,
} from './olympiadPrintTemplate';

export type { ContestExportPacket, ExportLanguage, ExportableProblemInput };
export { sanitizePdfFilename };

interface FlowItem {
  el: HTMLElement;
  forcePageBreakBefore?: boolean;
  keepWithNext?: boolean;
}

function getScopedStagingCss(): string {
  // Rewrite html/body selector so staging measurements inherit exact Noto Serif typography
  // without mutating the live parent document body styles.
  return OLYMPIAD_PRINT_CSS.replace(
    /html,\s*body\s*\{/,
    '.olymp-staging-root {',
  );
}

function createElementFromHtml(html: string): HTMLElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  const el = tpl.content.firstElementChild;
  if (!(el instanceof HTMLElement)) {
    const fallback = document.createElement('div');
    fallback.innerHTML = html.trim();
    return fallback;
  }
  return el;
}

async function waitForPrintFonts(doc: Document): Promise<void> {
  try {
    await Promise.all([
      doc.fonts.load('400 11pt "Noto Serif"'),
      doc.fonts.load('700 11pt "Noto Serif"'),
      doc.fonts.load('italic 400 11pt "Noto Serif"'),
      doc.fonts.load('400 9.5pt "JetBrains Mono"'),
    ]);
    await doc.fonts.ready;
  } catch {
    // Fallback cleanly if font loading throws in restricted environments
  }
}

async function waitForImages(root: HTMLElement, timeoutMs = 4000): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        window.setTimeout(done, timeoutMs);
      });
    }),
  );
}

function renderMarkdownChunkNodes(markdown: string): HTMLElement[] {
  if (!markdown.trim()) return [];
  const host = document.createElement('div');
  const root = createRoot(host);
  flushSync(() => {
    root.render(React.createElement(PureProseSegment, { content: markdown, printable: true }));
  });

  const container = host.firstElementChild as HTMLElement | null;
  if (!container) {
    root.unmount();
    return [];
  }

  // Clone static rendered DOM before unmounting React root
  const cloned = container.cloneNode(true) as HTMLElement;
  root.unmount();

  // Strip any copy-trap nodes, buttons, scripts, or interactive attributes
  cloned
    .querySelectorAll('[data-hidden-copy], .tyyoj-hidden-copy, button, script, iframe')
    .forEach((n) => n.remove());

  const nodes: HTMLElement[] = [];
  for (const child of Array.from(cloned.children)) {
    if (!(child instanceof HTMLElement)) continue;
    nodes.push(normalizeRenderedBlock(child));
  }
  return nodes;
}

function normalizeRenderedBlock(el: HTMLElement): HTMLElement {
  // Center standalone display math
  if (
    el.classList.contains('katex-display') ||
    (el.children.length === 1 && el.firstElementChild?.classList.contains('katex-display'))
  ) {
    const wrap = document.createElement('div');
    wrap.className = 'olymp-math-center';
    wrap.appendChild(el);
    return wrap;
  }

  // Convert image-only / non-katex-svg paragraphs into centered .olymp-figure blocks
  const isImageParagraph =
    el.tagName === 'P' &&
    !el.textContent?.trim() &&
    el.querySelectorAll('img, svg:not(.katex svg)').length > 0;
  const isBareSvg = el.tagName.toLowerCase() === 'svg' && !el.closest('.katex');

  if (isImageParagraph || isBareSvg) {
    const figure = document.createElement('div');
    figure.className = 'olymp-figure';
    if (isBareSvg) {
      figure.appendChild(el);
    } else {
      while (el.firstChild) {
        figure.appendChild(el.firstChild);
      }
    }
    return figure;
  }

  return el;
}

function buildProblemFlowItems(
  prob: ExportableProblemInput,
  lang: ExportLanguage,
  opts: {
    contestLabel?: string;
    forcePageBreakBefore?: boolean;
    stripSpoilers: boolean;
  },
): FlowItem[] {
  const items: FlowItem[] = [];
  const io = resolveProblemIoPair(prob, lang);

  items.push({
    el: createElementFromHtml(buildSingleProblemHeaderHtml(prob, lang, opts.contestLabel)),
    forcePageBreakBefore: Boolean(opts.forcePageBreakBefore),
    keepWithNext: true,
  });

  const blocks = resolveStatementPrintBlocks({
    statement: prob.statement ?? prob.description ?? '',
    input_format: prob.input_format,
    output_format: prob.output_format,
    constraints: prob.constraints,
    notes: prob.notes,
    samples: prob.samples,
    lang,
    stripSpoilers: opts.stripSpoilers,
  });

  for (const blk of blocks) {
    if (blk.kind === 'markdown') {
      for (const node of renderMarkdownChunkNodes(blk.content)) {
        items.push({
          el: node,
          keepWithNext: isKeepWithNextTag(node.tagName),
        });
      }
      continue;
    }

    if (blk.kind === 'sample') {
      const tpl = document.createElement('template');
      tpl.innerHTML = buildSampleTableHtml(
        { title: blk.title, input: blk.input, output: blk.output },
        io.input,
        io.output,
      ).trim();
      for (const child of Array.from(tpl.content.children)) {
        if (!(child instanceof HTMLElement)) continue;
        items.push({
          el: child,
          keepWithNext: child.classList.contains('olymp-sample-title'),
        });
      }
      if (blk.explain) {
        const expTitle = document.createElement('div');
        expTitle.className = 'olymp-callout-title';
        expTitle.textContent = lang === 'vi' ? 'Giải thích:' : 'Explanation:';
        items.push({ el: expTitle, keepWithNext: true });
        for (const node of renderMarkdownChunkNodes(blk.explain)) {
          items.push({
            el: node,
            keepWithNext: isKeepWithNextTag(node.tagName),
          });
        }
      }
      continue;
    }

    const box = document.createElement('div');
    box.className = 'olymp-callout';
    const defaultTitle =
      blk.kind === 'spoiler'
        ? lang === 'vi'
          ? 'Gợi ý'
          : 'Hint'
        : blk.calloutKind === 'warning'
          ? lang === 'vi'
            ? 'Lưu ý'
            : 'Warning'
          : blk.calloutKind === 'tip'
            ? lang === 'vi'
              ? 'Mẹo'
              : 'Tip'
            : lang === 'vi'
              ? 'Ghi chú'
              : 'Note';
    const titleEl = document.createElement('div');
    titleEl.className = 'olymp-callout-title';
    titleEl.textContent = blk.title || defaultTitle;
    box.appendChild(titleEl);
    for (const node of renderMarkdownChunkNodes(blk.body)) {
      box.appendChild(node);
    }
    items.push({ el: box });
  }

  return items;
}

function doesBodyOverflow(pageBody: HTMLElement): boolean {
  return pageBody.scrollHeight > pageBody.clientHeight + 0.5;
}

function splitListElement(
  listEl: HTMLUListElement | HTMLOListElement,
  pageBody: HTMLElement,
): { fitted: boolean; remainder: HTMLUListElement | HTMLOListElement | null } {
  const children = Array.from(listEl.children).filter(
    (c): c is HTMLLIElement => c.tagName === 'LI',
  );
  if (children.length < 2) {
    return { fitted: false, remainder: null };
  }

  const startAttr = listEl.tagName === 'OL' ? Number(listEl.getAttribute('start') || '1') : 1;
  const firstHalf = listEl.cloneNode(false) as HTMLUListElement | HTMLOListElement;
  if (listEl.tagName === 'OL' && startAttr > 1) {
    firstHalf.setAttribute('start', String(startAttr));
  }
  pageBody.appendChild(firstHalf);

  let taken = 0;
  for (const li of children) {
    firstHalf.appendChild(li);
    if (doesBodyOverflow(pageBody)) {
      firstHalf.removeChild(li);
      break;
    }
    taken += 1;
  }

  if (taken === 0) {
    pageBody.removeChild(firstHalf);
    children.forEach((li) => listEl.appendChild(li));
    return { fitted: false, remainder: null };
  }

  if (taken === children.length) {
    return { fitted: true, remainder: null };
  }

  const secondHalf = listEl.cloneNode(false) as HTMLUListElement | HTMLOListElement;
  if (listEl.tagName === 'OL') {
    secondHalf.setAttribute('start', String(startAttr + taken));
  }
  for (let i = taken; i < children.length; i += 1) {
    secondHalf.appendChild(children[i]);
  }
  return { fitted: true, remainder: secondHalf };
}

function splitTableElement(
  tableEl: HTMLTableElement,
  pageBody: HTMLElement,
): { fitted: boolean; remainder: HTMLTableElement | null } {
  const thead = tableEl.querySelector('thead');
  const tbody = tableEl.querySelector('tbody');
  const rows = Array.from(tbody ? tbody.children : tableEl.querySelectorAll('tr')).filter(
    (r): r is HTMLTableRowElement => r.tagName === 'TR' && (!thead || !thead.contains(r)),
  );
  if (rows.length < 2) {
    return { fitted: false, remainder: null };
  }

  const firstHalf = tableEl.cloneNode(false) as HTMLTableElement;
  if (thead) firstHalf.appendChild(thead.cloneNode(true));
  const firstBody = document.createElement('tbody');
  firstHalf.appendChild(firstBody);
  pageBody.appendChild(firstHalf);

  let taken = 0;
  for (const row of rows) {
    firstBody.appendChild(row);
    if (doesBodyOverflow(pageBody)) {
      firstBody.removeChild(row);
      break;
    }
    taken += 1;
  }

  if (taken === 0) {
    pageBody.removeChild(firstHalf);
    if (tbody) rows.forEach((r) => tbody.appendChild(r));
    return { fitted: false, remainder: null };
  }

  if (taken === rows.length) {
    return { fitted: true, remainder: null };
  }

  const secondHalf = tableEl.cloneNode(false) as HTMLTableElement;
  if (thead) secondHalf.appendChild(thead.cloneNode(true));
  const secondBody = document.createElement('tbody');
  for (let i = taken; i < rows.length; i += 1) {
    secondBody.appendChild(rows[i]);
  }
  secondHalf.appendChild(secondBody);
  return { fitted: true, remainder: secondHalf };
}

function buildPageShell(
  mode: 'single' | 'contest',
  contestHeaderMeta?: { title: string; date: string },
): { page: HTMLElement; body: HTMLElement; footer: HTMLElement } {
  const page = document.createElement('div');
  page.className = 'olymp-page';

  if (mode === 'contest' && contestHeaderMeta) {
    const hdr = document.createElement('div');
    hdr.className = 'olymp-page-header';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'olymp-page-header-title';
    titleSpan.textContent = contestHeaderMeta.title;
    const dateSpan = document.createElement('span');
    dateSpan.className = 'olymp-page-header-date';
    dateSpan.textContent = contestHeaderMeta.date;
    hdr.append(titleSpan, dateSpan);
    page.appendChild(hdr);
  }

  const body = document.createElement('div');
  body.className = 'olymp-body';
  const footer = document.createElement('div');
  footer.className = 'olymp-page-footer';
  page.append(body, footer);

  return { page, body, footer };
}

function paginateFlowItems(
  stagingRoot: HTMLElement,
  flowItems: FlowItem[],
  mode: 'single' | 'contest',
  lang: ExportLanguage,
  contestHeaderMeta?: { title: string; date: string },
): HTMLElement[] {
  const pages: Array<{ page: HTMLElement; body: HTMLElement; footer: HTMLElement }> = [];
  const startNewPage = () => {
    const shell = buildPageShell(mode, contestHeaderMeta);
    stagingRoot.appendChild(shell.page);
    pages.push(shell);
    return shell;
  };

  let cur = startNewPage();
  const queue = [...flowItems];

  while (queue.length > 0) {
    const item = queue.shift()!;
    if (item.forcePageBreakBefore && cur.body.children.length > 0) {
      cur = startNewPage();
    }

    cur.body.appendChild(item.el);
    if (!doesBodyOverflow(cur.body)) {
      const next = queue[0];
      if (item.keepWithNext && next && !next.forcePageBreakBefore && cur.body.children.length > 1) {
        // Probe companion node (or minimal first row of table/list) so heading never orphans
        const probeEl = next.el.cloneNode(true) as HTMLElement;
        if (probeEl.tagName === 'UL' || probeEl.tagName === 'OL') {
          while (probeEl.children.length > 1) probeEl.lastElementChild?.remove();
        } else if (probeEl.tagName === 'TABLE') {
          const tb = probeEl.querySelector('tbody');
          if (tb) {
            while (tb.children.length > 1) tb.lastElementChild?.remove();
          }
        }
        cur.body.appendChild(probeEl);
        const headingPlusNextOverflows = doesBodyOverflow(cur.body);
        cur.body.removeChild(probeEl);
        if (headingPlusNextOverflows) {
          cur.body.removeChild(item.el);
          cur = startNewPage();
          cur.body.appendChild(item.el);
        }
      }
      continue;
    }

    // Overflowed current page: remove whole candidate and attempt smart split or page advance
    cur.body.removeChild(item.el);

    if (item.el.tagName === 'UL' || item.el.tagName === 'OL') {
      const res = splitListElement(item.el as HTMLUListElement | HTMLOListElement, cur.body);
      if (res.fitted) {
        if (res.remainder) {
          cur = startNewPage();
          queue.unshift({ el: res.remainder });
        }
        continue;
      }
    } else if (item.el.tagName === 'TABLE') {
      const res = splitTableElement(item.el as HTMLTableElement, cur.body);
      if (res.fitted) {
        if (res.remainder) {
          cur = startNewPage();
          queue.unshift({ el: res.remainder });
        }
        continue;
      }
    }

    if (cur.body.children.length > 0) {
      cur = startNewPage();
      cur.body.appendChild(item.el);
      if (doesBodyOverflow(cur.body)) {
        // Single block exceeds an entire fresh page: split table/list if possible, else keep once to avoid infinite loop
        if (item.el.tagName === 'UL' || item.el.tagName === 'OL') {
          cur.body.removeChild(item.el);
          const res = splitListElement(item.el as HTMLUListElement | HTMLOListElement, cur.body);
          if (res.fitted && res.remainder) {
            cur = startNewPage();
            queue.unshift({ el: res.remainder });
          } else {
            cur.body.appendChild(item.el);
          }
        } else if (item.el.tagName === 'TABLE') {
          cur.body.removeChild(item.el);
          const res = splitTableElement(item.el as HTMLTableElement, cur.body);
          if (res.fitted && res.remainder) {
            cur = startNewPage();
            queue.unshift({ el: res.remainder });
          } else {
            cur.body.appendChild(item.el);
          }
        }
      }
    } else {
      cur.body.appendChild(item.el);
    }
  }

  const totalPages = pages.length;
  const pageCountSlot = stagingRoot.querySelector('#total-pages-slot');
  if (pageCountSlot) {
    pageCountSlot.textContent = String(totalPages).padStart(2, '0');
  }

  pages.forEach((shell, idx) => {
    shell.footer.textContent = formatPageFooter(idx + 1, totalPages, lang);
  });

  return pages.map((p) => p.page);
}

function collectLocalStylesheetsForPrint(): { stylesheetLinks: string[]; fontFaceCss: string } {
  const origin = window.location.origin;
  const stylesheetLinks: string[] = [];
  for (const link of Array.from(document.querySelectorAll('link[rel="stylesheet"]'))) {
    const href = (link as HTMLLinkElement).href || '';
    if (href.startsWith(origin)) {
      stylesheetLinks.push(`<link rel="stylesheet" href="${escapeHtml(href)}">`);
    }
  }

  // Also preserve Vite dev-injected <style> rules (fonts + KaTeX) when no built <link> exists
  const devStyleChunks: string[] = [];
  for (const styleEl of Array.from(document.head.querySelectorAll('style'))) {
    if (styleEl.hasAttribute('data-tyyoj-print-staging')) continue;
    const text = styleEl.textContent || '';
    if (
      text.includes('@font-face') ||
      text.includes('.katex') ||
      text.includes('Noto Serif') ||
      text.includes('JetBrains Mono')
    ) {
      devStyleChunks.push(text);
    }
  }

  return { stylesheetLinks, fontFaceCss: devStyleChunks.join('\n') };
}

async function printPagesInHiddenIframe(opts: {
  mode: 'single' | 'contest';
  filenameTitle: string;
  lang: ExportLanguage;
  pages: HTMLElement[];
}): Promise<void> {
  const { stylesheetLinks, fontFaceCss } = collectLocalStylesheetsForPrint();
  const htmlDoc = buildPrintIframeHtml({
    mode: opts.mode,
    title: opts.filenameTitle,
    lang: opts.lang,
    stylesheetLinks,
    fontFaceCss,
    pagesHtml: opts.pages.map((p) => p.outerHTML),
  });

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument;
  const iframeWin = iframe.contentWindow;
  if (!iframeDoc || !iframeWin) {
    iframe.remove();
    throw new Error('Could not initialize print frame.');
  }

  iframeDoc.open();
  iframeDoc.write(htmlDoc);
  iframeDoc.close();

  await waitForPrintFonts(iframeDoc);
  await waitForImages(iframeDoc.body);

  const previousTitle = document.title;
  document.title = opts.filenameTitle;

  await new Promise<void>((resolve) => {
    let resolved = false;
    let removed = false;
    const finishUi = () => {
      if (resolved) return;
      resolved = true;
      resolve();
    };
    const cleanup = () => {
      finishUi();
      if (removed) return;
      removed = true;
      document.title = previousTitle;
      window.removeEventListener('afterprint', cleanup);
      iframeWin.removeEventListener('afterprint', cleanup);
      window.setTimeout(() => {
        iframe.remove();
      }, 250);
    };

    window.addEventListener('afterprint', cleanup, { once: true });
    iframeWin.addEventListener('afterprint', cleanup, { once: true });

    iframeWin.focus();
    iframeWin.print();
    // Unblock button loading state even if browser runs non-modal print preview,
    // while keeping iframe mounted up to 60s until afterprint completes.
    window.setTimeout(finishUi, 800);
    window.setTimeout(cleanup, 60_000);
  });
}

async function runExportPipeline(opts: {
  mode: 'single' | 'contest';
  filenameTitle: string;
  lang: ExportLanguage;
  contestHeaderMeta?: { title: string; date: string };
  buildFlowItems: () => FlowItem[];
}): Promise<void> {
  const stagingStyle = document.createElement('style');
  stagingStyle.setAttribute('data-tyyoj-print-staging', 'true');
  stagingStyle.textContent = getScopedStagingCss();
  document.head.appendChild(stagingStyle);

  const stagingRoot = document.createElement('div');
  stagingRoot.className = 'olymp-staging-root';
  stagingRoot.setAttribute('aria-hidden', 'true');
  stagingRoot.style.position = 'fixed';
  stagingRoot.style.left = '-200vw';
  stagingRoot.style.top = '0';
  stagingRoot.style.width = '210mm';
  stagingRoot.style.visibility = 'hidden';
  stagingRoot.style.pointerEvents = 'none';
  stagingRoot.style.zIndex = '-1';
  document.body.appendChild(stagingRoot);

  try {
    await waitForPrintFonts(document);
    const flowItems = opts.buildFlowItems();
    for (const item of flowItems) {
      stagingRoot.appendChild(item.el);
    }
    await waitForImages(stagingRoot);
    // Detach pre-rendered nodes cleanly before paginating into A4 shells
    stagingRoot.innerHTML = '';

    const pages = paginateFlowItems(
      stagingRoot,
      flowItems,
      opts.mode,
      opts.lang,
      opts.contestHeaderMeta,
    );

    await printPagesInHiddenIframe({
      mode: opts.mode,
      filenameTitle: opts.filenameTitle,
      lang: opts.lang,
      pages,
    });
  } finally {
    stagingRoot.remove();
    stagingStyle.remove();
  }
}

/**
 * Exports a single problem as an Olympiad/LaTeX-style A4 PDF (no contest banner/header).
 */
export async function exportProblemToPdf(
  problem: ExportableProblemInput,
  lang: ExportLanguage,
): Promise<void> {
  const filenameTitle = sanitizePdfFilename(problem.code, problem.name);
  await runExportPipeline({
    mode: 'single',
    filenameTitle,
    lang,
    buildFlowItems: () =>
      buildProblemFlowItems(problem, lang, {
        stripSpoilers: false,
      }),
  });
}

/**
 * Exports a full contest packet (cover banner, overview table, rules, running header,
 * dynamic page totals, and paginated ordered problems) as a vector A4 PDF.
 */
export async function exportContestToPdf(
  packet: ContestExportPacket,
  lang: ExportLanguage,
): Promise<void> {
  const c = packet.contest;
  const filenameTitle = sanitizePdfFilename(c.key, c.name);
  const localizedDate = formatExamDate(c.start_time, lang);

  await runExportPipeline({
    mode: 'contest',
    filenameTitle,
    lang,
    contestHeaderMeta: {
      title: c.name,
      date: localizedDate,
    },
    buildFlowItems: () => {
      const items: FlowItem[] = [];
      let extraRulesHtml = '';
      const rawRules = (c.rules_markdown || c.description || '').trim();
      if (rawRules) {
        const renderedRules = renderMarkdownChunkNodes(rawRules);
        extraRulesHtml = renderedRules.map((el) => el.outerHTML).join('');
      }
      items.push({
        el: createElementFromHtml(buildContestCoverHtml(packet, lang, localizedDate, extraRulesHtml)),
      });

      packet.problems.forEach((prob, idx) => {
        const label = prob.label || String(idx + 1);
        const probItems = buildProblemFlowItems(prob, lang, {
          contestLabel: label,
          forcePageBreakBefore: idx > 0,
          stripSpoilers: true,
        });
        items.push(...probItems);
      });

      return items;
    },
  });
}
