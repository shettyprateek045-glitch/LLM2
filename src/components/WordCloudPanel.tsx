import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import CloudLayout from 'd3-cloud';
import type { PlacedSprite } from 'd3-cloud';
import { Download, Plus, X } from 'lucide-react';
import { analyzeWordFrequencies } from '../lib/wordFrequency.ts';
import type { TermFrequency } from '../lib/wordFrequency.ts';

type OrientationMode = 'horizontal' | 'mixed';

interface WordCloudPanelProps {
  text: string;
  sourceLabel: string;
  theme?: 'light' | 'dark';
  onFocusTerm?: (term: string) => void;
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CLOUD_HEIGHT = 320;
const LIGHT_PALETTE = ['#64748b', '#475569', '#334155', '#1e40af', '#1d4ed8'] as const;
const DARK_PALETTE = ['#94a3b8', '#cbd5e1', '#e2e8f0', '#60a5fa', '#3b82f6'] as const;

export function WordCloudPanel({
  text,
  sourceLabel,
  theme = 'light',
  onFocusTerm,
}: WordCloudPanelProps) {
  const [maxTerms, setMaxTerms] = useState<number>(45);
  const [orientation, setOrientation] = useState<OrientationMode>('horizontal');
  const [selectedTerm, setSelectedTerm] = useState<TermFrequency | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(540);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const analysis = useMemo(
    () => analyzeWordFrequencies(text, maxTerms),
    [text, maxTerms]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.max(280, Math.floor(el.getBoundingClientRect().width));
      setContainerWidth((prev) => (Math.abs(prev - next) > 8 ? next : prev));
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (
      selectedTerm &&
      !analysis.terms.some((term) => term.text === selectedTerm.text)
    ) {
      setSelectedTerm(null);
    }
  }, [analysis.terms, selectedTerm]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    if (analysis.terms.length === 0) return;

    let cancelled = false;
    const palette = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;

    const renderCloud = () => {
      if (cancelled || !svgRef.current) return;

      const currentSvg = d3.select(svgRef.current);
      currentSvg.selectAll('*').remove();

      const counts = analysis.terms.map((t) => t.count);
      const minCount = d3.min(counts) ?? 1;
      const maxCount = d3.max(counts) ?? 1;

      const fontScale = d3
        .scaleSqrt()
        .domain([minCount, Math.max(maxCount, minCount + 1)])
        .range([13, 40]);

      const colorScale = d3
        .scaleQuantize<string>()
        .domain([minCount, Math.max(maxCount, minCount + 1)])
        .range([...palette]);

      const prng = createSeededRandom(42 + maxTerms + (orientation === 'mixed' ? 7 : 0));

      const layout = new CloudLayout()
        .size([containerWidth, CLOUD_HEIGHT])
        .overflow(false)
        .strategy('archimedean')
        .random(prng);

      const placedWords: PlacedSprite<TermFrequency>[] = [];

      for (let i = 0; i < analysis.terms.length; i += 1) {
        const term = analysis.terms[i];
        const fontSize = Math.max(12, Math.round(fontScale(term.count)));
        const fontFamily =
          fontSize >= 28 ? 'Fraunces, Georgia, serif' : 'Plus Jakarta Sans, sans-serif';
        const fontWeight = fontSize >= 20 ? 600 : 500;
        const rotate = orientation === 'mixed' && i % 4 === 2 ? -90 : 0;

        const sprite = layout.getSprite(term.text, {
          datum: term,
          font: fontFamily,
          fontWeight,
          fontSize,
          rotate,
          padding: 6,
        });

        if (!sprite) continue;
        const placed = layout.place(sprite);
        if (placed) placedWords.push(placed);
      }

      currentSvg
        .attr('viewBox', `0 0 ${containerWidth} ${CLOUD_HEIGHT}`)
        .attr('width', '100%')
        .attr('height', CLOUD_HEIGHT);

      const group = currentSvg
        .append('g')
        .attr('transform', `translate(${containerWidth / 2},${CLOUD_HEIGHT / 2})`);

      const texts = group
        .selectAll<SVGTextElement, PlacedSprite<TermFrequency>>('text')
        .data(placedWords)
        .enter()
        .append('text')
        .style('font-family', (d) => d.font)
        .style('font-size', (d) => `${d.size}px`)
        .style('font-weight', (d) => String(d.weight))
        .style('fill', (d) => colorScale(d.datum.count))
        .style('cursor', 'pointer')
        .style('user-select', 'none')
        .style('transition', 'opacity 150ms ease')
        .attr('text-anchor', 'middle')
        .attr('transform', (d) => `translate(${d.x},${d.y}) rotate(${d.rotate})`)
        .text((d) => d.text)
        .on('click', (_event, d) => {
          setSelectedTerm((prev) => (prev?.text === d.datum.text ? null : d.datum));
        })
        .on('mouseenter', function () {
          d3.select(this).style('opacity', 0.72);
        })
        .on('mouseleave', function () {
          d3.select(this).style('opacity', 1);
        });

      texts
        .append('title')
        .text(
          (d) =>
            `${d.datum.text}: ${d.datum.count} ${
              d.datum.count === 1 ? 'occurrence' : 'occurrences'
            } (${d.datum.sharePercent}%)`
        );
    };

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(renderCloud);
    } else {
      renderCloud();
    }

    return () => {
      cancelled = true;
    };
  }, [analysis.terms, containerWidth, maxTerms, orientation, theme]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    d3.select(svgEl)
      .selectAll<SVGTextElement, PlacedSprite<TermFrequency>>('text')
      .style('transition', 'opacity 150ms ease')
      .style('opacity', (d) =>
        selectedTerm && d.datum.text !== selectedTerm.text ? 0.28 : 1
      );
  }, [selectedTerm]);

  const handleExportSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rawSvg = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'document-word-cloud.svg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (analysis.terms.length === 0) {
    return (
      <div className="py-10 text-center space-y-2 max-w-md mx-auto">
        <h3 className="font-serif text-lg font-semibold text-slate-900 dark:text-slate-100">
          Not enough text for a word cloud yet
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Paste or upload a document to visualize its most frequent terms using D3.
        </p>
      </div>
    );
  }

  const topTerms = analysis.terms.slice(0, 10);
  const highestCount = topTerms[0]?.count ?? 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Keyword Frequency Cloud
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {sourceLabel} · {analysis.uniqueSignificantTerms.toLocaleString()} unique terms ·{' '}
            {analysis.significantTokens.toLocaleString()} indexed tokens
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Maximum terms displayed"
            className="flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5"
          >
            {[25, 45, 70].map((limit) => (
              <button
                key={limit}
                type="button"
                onClick={() => setMaxTerms(limit)}
                className={`rounded-md px-2 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                  maxTerms === limit
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {limit}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Word orientation"
            className="flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5"
          >
            {(
              [
                { id: 'horizontal', label: 'Horizontal' },
                { id: 'mixed', label: 'Mixed 90°' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrientation(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  orientation === opt.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SVG</span>
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
      >
        <svg
          ref={svgRef}
          role="img"
          aria-label="Word cloud of frequent document terms"
          className="block w-full"
          style={{ height: `${CLOUD_HEIGHT}px` }}
        />
      </div>

      {selectedTerm ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/40 px-4 py-3">
          <div className="text-xs text-slate-800 dark:text-slate-200 tabular-nums">
            <span className="font-semibold text-slate-900 dark:text-white text-sm">
              {selectedTerm.text}
            </span>
            <span className="mx-2 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span>
              {selectedTerm.count} {selectedTerm.count === 1 ? 'occurrence' : 'occurrences'}
            </span>
            <span className="mx-2 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span>{selectedTerm.sharePercent}% of significant terms</span>
          </div>

          <div className="flex items-center gap-2">
            {onFocusTerm && (
              <button
                type="button"
                onClick={() => onFocusTerm(selectedTerm.text)}
                className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prioritize Topic</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedTerm(null)}
              aria-label="Clear term selection"
              className="rounded-md p-1 text-slate-500 hover:bg-blue-100/70 dark:hover:bg-blue-900/50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Click any term in the cloud or table below to inspect frequency or add it to priority topics.
        </p>
      )}

      <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Top 10 Frequent Terms
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">Stop words filtered</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
          {topTerms.map((term) => {
            const widthPercent = Math.max(8, Math.round((term.count / highestCount) * 100));
            const isSelected = selectedTerm?.text === term.text;
            return (
              <button
                key={term.text}
                type="button"
                onClick={() =>
                  setSelectedTerm((prev) => (prev?.text === term.text ? null : term))
                }
                className="group text-left space-y-1 py-1 rounded transition-colors cursor-pointer"
              >
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span
                    className={`font-medium truncate ${
                      isSelected
                        ? 'text-blue-700 dark:text-blue-400 font-semibold'
                        : 'text-slate-800 dark:text-slate-200 group-hover:text-blue-700 dark:group-hover:text-blue-400'
                    }`}
                  >
                    {term.text}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {term.count} · {term.sharePercent}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-colors ${
                      isSelected
                        ? 'bg-blue-700 dark:bg-blue-500'
                        : 'bg-slate-400 dark:bg-slate-600 group-hover:bg-blue-600'
                    }`}
                    style={{ width: `${widthPercent}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
