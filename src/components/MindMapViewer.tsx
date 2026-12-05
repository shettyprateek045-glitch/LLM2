import { useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  ChevronDown,
  ChevronRight,
  Download,
  GitBranch,
  Maximize2,
  Network,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MindMapData } from '../shared/platform.ts';

interface MindMapViewerProps {
  data: MindMapData;
}

interface TreeDatum {
  id: string;
  label: string;
  detail: string;
  depthLevel: 0 | 1 | 2;
  branchIndex: number;
  hasHiddenChildren?: boolean;
  childCount?: number;
  children?: TreeDatum[];
}

const BRANCH_PALETTE = [
  { stroke: '#2563eb', fill: '#eff6ff', darkFill: '#1e3a5f', text: '#1d4ed8', darkText: '#93c5fd' },
  { stroke: '#0d9488', fill: '#f0fdfa', darkFill: '#134e4a', text: '#0f766e', darkText: '#5eead4' },
  { stroke: '#7c3aed', fill: '#f5f3ff', darkFill: '#3b0764', text: '#6d28d9', darkText: '#c4b5fd' },
  { stroke: '#d97706', fill: '#fffbeb', darkFill: '#451a03', text: '#b45309', darkText: '#fcd34d' },
  { stroke: '#e11d48', fill: '#fff1f2', darkFill: '#4c0519', text: '#be123c', darkText: '#fda4af' },
  { stroke: '#059669', fill: '#ecfdf5', darkFill: '#064e3b', text: '#047857', darkText: '#6ee7b7' },
  { stroke: '#4f46e5', fill: '#eef2ff', darkFill: '#1e1b4b', text: '#4338ca', darkText: '#a5b4fc' },
  { stroke: '#0284c7', fill: '#f0f9ff', darkFill: '#0c4a6e', text: '#0369a1', darkText: '#7dd3fc' },
];

function truncateLabel(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export function MindMapViewer({ data }: MindMapViewerProps) {
  const [layoutMode, setLayoutMode] = useState<'tree' | 'radial'>('tree');
  const [collapsedBranches, setCollapsedBranches] = useState<Record<number, boolean>>({});
  const [selectedId, setSelectedId] = useState<string>('root');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const rootDatum = useMemo<TreeDatum>(() => {
    return {
      id: 'root',
      label: data.centralTopic,
      detail: data.summary,
      depthLevel: 0,
      branchIndex: -1,
      childCount: data.branches.length,
      children: data.branches.map((branch, bIdx) => {
        const isCollapsed = Boolean(collapsedBranches[bIdx]);
        return {
          id: `branch-${bIdx}`,
          label: branch.label,
          detail: branch.summary,
          depthLevel: 1 as const,
          branchIndex: bIdx,
          hasHiddenChildren: isCollapsed && branch.children.length > 0,
          childCount: branch.children.length,
          children: isCollapsed
            ? []
            : branch.children.map((child, cIdx) => ({
                id: `branch-${bIdx}-child-${cIdx}`,
                label: child.label,
                detail: child.detail || '',
                depthLevel: 2 as const,
                branchIndex: bIdx,
              })),
        };
      }),
    };
  }, [data, collapsedBranches]);

  const { nodes, links, viewBox } = useMemo(() => {
    const hierarchy = d3.hierarchy<TreeDatum>(rootDatum);

    if (layoutMode === 'radial') {
      const radius = 260;
      const treeLayout = d3
        .tree<TreeDatum>()
        .size([2 * Math.PI, radius])
        .separation((a, b) => (a.parent === b.parent ? 1.15 : 2) / Math.max(a.depth, 1));

      const laidOut = treeLayout(hierarchy);
      const radialPoint = (angle: number, r: number) => ({
        x: r * Math.cos(angle - Math.PI / 2),
        y: r * Math.sin(angle - Math.PI / 2),
      });

      const computedNodes = laidOut.descendants().map((node) => {
        const pos = node.depth === 0 ? { x: 0, y: 0 } : radialPoint(node.x, node.y);
        return {
          datum: node.data,
          x: pos.x,
          y: pos.y,
          angle: node.x,
        };
      });

      const linkGen = d3
        .linkRadial<d3.HierarchyPointLink<TreeDatum>, d3.HierarchyPointNode<TreeDatum>>()
        .angle((d) => d.x)
        .radius((d) => d.y);

      const computedLinks = laidOut.links().map((lnk) => ({
        id: `${lnk.source.data.id}->${lnk.target.data.id}`,
        path: linkGen(lnk) || '',
        branchIndex: lnk.target.data.branchIndex,
      }));

      return {
        nodes: computedNodes,
        links: computedLinks,
        viewBox: '-430 -360 860 720',
      };
    }

    // Horizontal tree layout
    const leafCount = Math.max(hierarchy.leaves().length, 6);
    const height = Math.max(460, leafCount * 46);
    const width = 620;
    const treeLayout = d3.tree<TreeDatum>().size([height - 60, width]);
    const laidOut = treeLayout(hierarchy);

    const computedNodes = laidOut.descendants().map((node) => ({
      datum: node.data,
      x: node.y + 110,
      y: node.x + 30,
      angle: 0,
    }));

    const linkGen = d3
      .linkHorizontal<d3.HierarchyPointLink<TreeDatum>, d3.HierarchyPointNode<TreeDatum>>()
      .x((d) => d.y + 110)
      .y((d) => d.x + 30);

    const computedLinks = laidOut.links().map((lnk) => ({
      id: `${lnk.source.data.id}->${lnk.target.data.id}`,
      path: linkGen(lnk) || '',
      branchIndex: lnk.target.data.branchIndex,
    }));

    return {
      nodes: computedNodes,
      links: computedLinks,
      viewBox: `0 0 ${width + 320} ${height}`,
    };
  }, [rootDatum, layoutMode]);

  const selectedNode = useMemo(() => {
    const match = nodes.find((n) => n.datum.id === selectedId);
    return match?.datum ?? rootDatum;
  }, [nodes, selectedId, rootDatum]);

  const toggleBranch = (branchIndex: number) => {
    setCollapsedBranches((prev) => ({ ...prev, [branchIndex]: !prev[branchIndex] }));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-node-interactive="true"]')) return;
    setIsDragging(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    setPan({
      x: dragOriginRef.current.panX + dx,
      y: dragOriginRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.centralTopic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'mind-map'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedPalette =
    selectedNode.branchIndex >= 0
      ? BRANCH_PALETTE[selectedNode.branchIndex % BRANCH_PALETTE.length]
      : null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
          <button
            type="button"
            onClick={() => {
              setLayoutMode('tree');
              resetView();
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              layoutMode === 'tree'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>Hierarchy</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLayoutMode('radial');
              resetView();
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              layoutMode === 'radial'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            <span>Radial</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 w-10 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset view"
            onClick={resetView}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>SVG</span>
          </button>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={viewBox}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-[460px] select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          role="img"
          aria-label={`Interactive mind map for ${data.centralTopic}`}
        >
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Links */}
            {links.map((lnk) => {
              const palette =
                BRANCH_PALETTE[Math.max(0, lnk.branchIndex) % BRANCH_PALETTE.length];
              return (
                <path
                  key={lnk.id}
                  d={lnk.path}
                  fill="none"
                  stroke={palette.stroke}
                  strokeOpacity={0.45}
                  strokeWidth={2}
                />
              );
            })}

            {/* Nodes */}
            {nodes.map(({ datum, x, y, angle }) => {
              const isSelected = datum.id === selectedId;
              const palette =
                datum.branchIndex >= 0
                  ? BRANCH_PALETTE[datum.branchIndex % BRANCH_PALETTE.length]
                  : null;
              const isRoot = datum.depthLevel === 0;
              const isBranch = datum.depthLevel === 1;
              const labelText = truncateLabel(datum.label, isRoot ? 26 : isBranch ? 24 : 28);
              const boxWidth = Math.max(isRoot ? 156 : isBranch ? 142 : 148, labelText.length * 6.8 + 26);
              const boxHeight = isRoot ? 40 : isBranch ? 32 : 26;

              // For radial leaf nodes, place text outside dot neatly
              if (layoutMode === 'radial' && !isRoot) {
                const isRightSide = angle < Math.PI;
                const textAnchor = isRightSide ? 'start' : 'end';
                const textOffsetX = isRightSide ? 11 : -11;
                return (
                  <g
                    key={datum.id}
                    transform={`translate(${x}, ${y})`}
                    data-node-interactive="true"
                    onClick={() => setSelectedId(datum.id)}
                    onDoubleClick={() => {
                      if (isBranch) toggleBranch(datum.branchIndex);
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      r={isBranch ? 7 : 4.5}
                      fill={isSelected ? palette?.stroke || '#1d4ed8' : '#ffffff'}
                      stroke={palette?.stroke || '#2563eb'}
                      strokeWidth={isSelected ? 3 : 2}
                    />
                    <text
                      x={textOffsetX}
                      y={4}
                      textAnchor={textAnchor}
                      className={`text-[11px] ${
                        isBranch
                          ? 'font-semibold fill-slate-900 dark:fill-slate-100'
                          : 'font-normal fill-slate-700 dark:fill-slate-300'
                      }`}
                    >
                      {labelText}
                      {datum.hasHiddenChildren ? ` (+${datum.childCount})` : ''}
                    </text>
                  </g>
                );
              }

              return (
                <g
                  key={datum.id}
                  transform={`translate(${x}, ${y})`}
                  data-node-interactive="true"
                  onClick={() => setSelectedId(datum.id)}
                  onDoubleClick={() => {
                    if (isBranch) toggleBranch(datum.branchIndex);
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={isRoot ? -boxWidth / 2 : -10}
                    y={-boxHeight / 2}
                    width={boxWidth}
                    height={boxHeight}
                    rx={isRoot ? 10 : 7}
                    fill={
                      isRoot
                        ? '#1d4ed8'
                        : isSelected
                          ? palette?.stroke || '#2563eb'
                          : '#ffffff'
                    }
                    stroke={isRoot ? '#1e40af' : palette?.stroke || '#2563eb'}
                    strokeWidth={isSelected ? 2.2 : 1.3}
                    className={!isRoot && !isSelected ? 'dark:fill-slate-900' : ''}
                  />
                  <text
                    x={isRoot ? 0 : 4}
                    y={4}
                    textAnchor={isRoot ? 'middle' : 'start'}
                    className={`text-[11.5px] ${
                      isRoot
                        ? 'font-semibold fill-white'
                        : isSelected
                          ? 'font-semibold fill-white'
                          : isBranch
                            ? 'font-semibold fill-slate-900 dark:fill-slate-100'
                            : 'font-normal fill-slate-700 dark:fill-slate-300'
                    }`}
                  >
                    {labelText}
                    {datum.hasHiddenChildren ? ` (+${datum.childCount})` : ''}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <div className="pointer-events-none absolute bottom-2.5 left-3 text-[11px] text-slate-500 dark:text-slate-400">
          Drag canvas to pan · Click node to inspect · Double-click branch to collapse/expand
        </div>
      </div>

      {/* Selected Node Inspector & Branch Toggles */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-1.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: selectedPalette?.stroke || '#1d4ed8' }}
            />
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {selectedNode.depthLevel === 0
                ? 'Central Topic'
                : selectedNode.depthLevel === 1
                  ? 'Primary Branch'
                  : 'Supporting Concept'}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {selectedNode.label}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {selectedNode.detail || 'No additional detail provided for this node.'}
          </p>
        </div>

        <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Branches ({data.branches.length})
          </p>
          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
            {data.branches.map((branch, idx) => {
              const collapsed = Boolean(collapsedBranches[idx]);
              const palette = BRANCH_PALETTE[idx % BRANCH_PALETTE.length];
              return (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 text-xs py-1"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(`branch-${idx}`)}
                    className="flex items-center gap-2 text-left text-slate-800 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 truncate cursor-pointer"
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: palette.stroke }}
                    />
                    <span className="truncate font-medium">{branch.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBranch(idx)}
                    aria-label={collapsed ? `Expand ${branch.label}` : `Collapse ${branch.label}`}
                    className="inline-flex items-center gap-0.5 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                  >
                    {collapsed ? (
                      <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    <span>{branch.children.length}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
