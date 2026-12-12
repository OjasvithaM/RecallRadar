import { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape, { type Core } from 'cytoscape';
import { Maximize2, Search, ZoomIn, ZoomOut } from 'lucide-react';
import type { ImpactGraphData } from '../../types/recall';
import { StatusIndicator } from '../shared/StatusIndicator';

const NODE_COLORS: Record<string, string> = {
  manufacturer: '#8B5CF6',
  supplier: '#0EA5E9',
  product: '#06B6D4',
  batch: '#F59E0B',
  warehouse: '#3B82F6',
  inventory: '#10B981',
  invoice: '#6366F1',
  sales_transaction: '#EC4899',
};

const NODE_SHAPES: Record<string, string> = {
  manufacturer: 'hexagon',
  supplier: 'diamond',
  product: 'round-rectangle',
  batch: 'tag',
  warehouse: 'barrel',
  inventory: 'ellipse',
  invoice: 'rectangle',
  sales_transaction: 'triangle',
};

export function ImpactGraph({ data }: { data: ImpactGraphData }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);

  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('all');
  const [selectedNode, setSelectedNode] = useState<ImpactGraphData['nodes'][0] | null>(null);

  const warehouseOptions = useMemo(() => {
    return data.nodes.filter((n) => n.type === 'warehouse').map((n) => n.label);
  }, [data.nodes]);

  const filteredData = useMemo(() => {
    let allowedNodeIds = new Set(data.nodes.map((n) => n.id));

    if (warehouseFilter !== 'all') {
      const whId = `wh:${warehouseFilter}`;
      const connectedToWh = new Set<string>([whId]);
      // Traverse 3 hops back from selected warehouse so full path shows
      for (let pass = 0; pass < 3; pass++) {
        for (const e of data.edges) {
          if (connectedToWh.has(e.target)) connectedToWh.add(e.source);
          if (connectedToWh.has(e.source)) connectedToWh.add(e.target);
        }
      }
      allowedNodeIds = connectedToWh;
    }

    const finalNodes = data.nodes.filter((n) => {
      if (!allowedNodeIds.has(n.id)) return false;
      if (typeFilter !== 'all' && n.type !== typeFilter && n.type !== 'product' && n.type !== 'batch') {
        return false;
      }
      if (searchText.trim()) {
        const q = searchText.trim().toLowerCase();
        const hay = `${n.label} ${n.type} ${JSON.stringify(n.metadata)}`.toLowerCase();
        if (!hay.includes(q) && n.type !== 'product') return false;
      }
      return true;
    });

    const nodeSet = new Set(finalNodes.map((n) => n.id));
    const finalEdges = data.edges.filter((e) => nodeSet.has(e.source) && nodeSet.has(e.target));

    return { nodes: finalNodes, edges: finalEdges };
  }, [data, warehouseFilter, typeFilter, searchText]);

  useEffect(() => {
    if (!containerRef.current) return;

    const elements = [
      ...filteredData.nodes.map((n) => ({
        data: {
          id: n.id,
          label: n.label,
          nodeType: n.type,
          status: n.status,
          color: NODE_COLORS[n.type] ?? '#64748B',
          shape: NODE_SHAPES[n.type] ?? 'ellipse',
        },
      })),
      ...filteredData.edges.map((e) => ({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.relationship,
          certainty: e.certainty,
        },
      })),
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'background-color': 'data(color)',
            shape: 'data(shape)' as never,
            color: '#E2E8F0',
            'font-size': '10px',
            'font-family': 'Public Sans, sans-serif',
            'text-valign': 'bottom',
            'text-margin-y': 7,
            'text-wrap': 'wrap',
            'text-max-width': '96px',
            width: 32,
            height: 32,
            'border-width': 2,
            'border-color': '#0F172A',
          },
        },
        {
          selector: 'node[status = "unresolved"]',
          style: {
            'border-color': '#F59E0B',
            'border-style': 'dashed',
            'border-width': 2,
          },
        },
        {
          selector: 'node:selected',
          style: {
            'border-color': '#22D3EE',
            'border-width': 3,
          },
        },
        {
          selector: 'edge',
          style: {
            width: 2,
            'line-color': '#475569',
            'target-arrow-color': '#475569',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            label: '',
            'font-size': '8px',
            color: '#CBD5E1',
            'text-rotation': 'autorotate',
            'text-background-color': '#080D1A',
            'text-background-opacity': 0.9,
            'text-background-padding': '2px',
          },
        },
        {
          selector: 'edge.highlighted',
          style: {
            label: 'data(label)',
            width: 2.5,
          },
        },
        {
          selector: 'edge[certainty = "confirmed"]',
          style: {
            'line-color': '#10B981',
            'target-arrow-color': '#10B981',
          },
        },
        {
          selector: 'edge[certainty = "probable"]',
          style: {
            'line-color': '#F59E0B',
            'target-arrow-color': '#F59E0B',
          },
        },
        {
          selector: 'edge[certainty = "uncertain"]',
          style: {
            'line-color': '#94A3B8',
            'target-arrow-color': '#94A3B8',
            'line-style': 'dashed',
          },
        },
        {
          selector: 'edge[certainty = "missing_link"]',
          style: {
            'line-color': '#EF4444',
            'target-arrow-color': '#EF4444',
            'line-style': 'dotted',
          },
        },
        {
          selector: '.dimmed',
          style: {
            opacity: 0.2,
          },
        },
      ],
      layout: {
        name: 'breadthfirst',
        directed: true,
        padding: 36,
        spacingFactor: 1.85,
        avoidOverlap: true,
        nodeDimensionsIncludeLabels: true,
      },
    });

    cy.on('tap', 'node', (evt) => {
      const nodeId = evt.target.id();
      const found = data.nodes.find((n) => n.id === nodeId) ?? null;
      setSelectedNode(found);

      cy.elements().addClass('dimmed').removeClass('highlighted');
      const neighborhood = evt.target.closedNeighborhood();
      neighborhood.removeClass('dimmed');
      neighborhood.edges().addClass('highlighted');
    });

    cy.on('tap', (evt) => {
      if (evt.target === cy) {
        setSelectedNode(null);
        cy.elements().removeClass('dimmed highlighted');
      }
    });

    cyRef.current = cy;

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [filteredData, data.nodes]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#0F172A] p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter product, batch, SKU..."
              aria-label="Filter graph nodes"
              className="h-8 pl-8 pr-3 rounded-md border border-slate-700 bg-[#080D1A] text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by warehouse"
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-700 bg-[#080D1A] px-2.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All Warehouses</option>
            {warehouseOptions.map((wh) => (
              <option key={wh} value={wh}>
                {wh}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by entity type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-700 bg-[#080D1A] px-2.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All Entity Types</option>
            <option value="inventory">Inventory Only</option>
            <option value="invoice">Invoices Only</option>
            <option value="sales_transaction">Sales Transactions Only</option>
            <option value="supplier">Suppliers</option>
            <option value="warehouse">Warehouses</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Zoom in graph"
            onClick={() => cyRef.current?.zoom((cyRef.current.zoom() ?? 1) * 1.2)}
            className="p-1.5 rounded-md border border-slate-700 bg-[#080D1A] text-slate-300 hover:text-slate-100 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out graph"
            onClick={() => cyRef.current?.zoom((cyRef.current.zoom() ?? 1) * 0.8)}
            className="p-1.5 rounded-md border border-slate-700 bg-[#080D1A] text-slate-300 hover:text-slate-100 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Fit graph to view"
            onClick={() => {
              cyRef.current?.elements().removeClass('dimmed');
              cyRef.current?.fit(undefined, 28);
              setSelectedNode(null);
            }}
            className="p-1.5 rounded-md border border-slate-700 bg-[#080D1A] text-slate-300 hover:text-slate-100 cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3 rounded-lg border border-slate-800/80 bg-[#080D1A] relative overflow-hidden">
          <div
            ref={containerRef}
            data-testid="impact-cytoscape-canvas"
            className="w-full h-[520px]"
          />
          <div className="border-t border-slate-800/80 bg-[#0F172A] px-4 py-2.5 flex flex-wrap items-center gap-5 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-emerald-500 inline-block" /> Confirmed Link
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-amber-500 inline-block" /> Probable Link
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 border-t border-dashed border-slate-400 inline-block" /> Uncertain Link
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 border-t border-dotted border-rose-500 inline-block" /> Missing Provenance Link
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-100">Node & Source Inspector</h3>
          {!selectedNode ? (
            <div className="mt-4 text-xs text-slate-400 leading-relaxed">
              Click any node in the Impact Chain graph to highlight connected batches, warehouses, invoices, and underlying source records.
              <div className="mt-4 pt-4 border-t border-slate-800 space-y-2 font-mono tabular-nums text-[11px]">
                <div>Visible nodes: {filteredData.nodes.length}</div>
                <div>Visible relationships: {filteredData.edges.length}</div>
                <div>
                  Missing links:{' '}
                  {filteredData.edges.filter((e) => e.certainty === 'missing_link').length}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <div className="text-slate-400 capitalize">{selectedNode.type.replace('_', ' ')}</div>
                <div className="text-sm font-semibold text-slate-100 mt-0.5">{selectedNode.label}</div>
                <div className="mt-1.5">
                  <StatusIndicator status={selectedNode.status} />
                </div>
              </div>

              {selectedNode.sourceRef && (
                <div className="pt-3 border-t border-slate-800">
                  <div className="text-slate-400">Source Record Reference</div>
                  <div className="font-mono text-cyan-300 mt-0.5">{selectedNode.sourceRef}</div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-800 space-y-1.5">
                <div className="text-slate-400 font-medium">Attributes</div>
                {Object.entries(selectedNode.metadata).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 capitalize">{k}</span>
                    <span className="font-mono text-slate-200 text-right truncate max-w-[160px]">
                      {String(v)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
