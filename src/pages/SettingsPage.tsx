import { useState, type FormEvent } from 'react';
import { RefreshCw, Save, Trash2, Upload } from 'lucide-react';
import type { InvestigationSummary, MatchingConfig } from '../types/recall';

interface SettingsPageProps {
  investigationId: string | null;
  investigations: InvestigationSummary[];
  config: MatchingConfig | null;
  onSaveConfig: (config: MatchingConfig) => Promise<void>;
  onRematch: () => Promise<void>;
  onUploadDataset: (formData: FormData) => Promise<void>;
  onDeleteInvestigation: (id: string) => Promise<void>;
}

export function SettingsPage({
  investigationId,
  investigations,
  config,
  onSaveConfig,
  onRematch,
  onUploadDataset,
  onDeleteInvestigation,
}: SettingsPageProps) {
  const [formCfg, setFormCfg] = useState<MatchingConfig>(
    config ?? {
      verifiedThreshold: 0.82,
      probableThreshold: 0.52,
      identifierWeight: 0.42,
      fuzzyWeight: 0.24,
      semanticWeight: 0.14,
      attributeWeight: 0.2,
      conflictPenalty: 0.35,
    }
  );
  const [sourceType, setSourceType] = useState('inventory');
  const [datasetFile, setDatasetFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [rematching, setRematching] = useState(false);

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig(formCfg);
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!datasetFile || !investigationId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('sourceType', sourceType);
      fd.append('file', datasetFile);
      await onUploadDataset(fd);
      setDatasetFile(null);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">
          Dataset Ingestion & Matching Engine Settings
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Import fragmented CSV/Excel business records and tune multi-stage Product Identity Reconstruction thresholds.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CSV / Excel Dataset Uploader */}
        <form
          onSubmit={handleUpload}
          className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Upload Supply-Chain Dataset (CSV / Excel)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Expected columns: product_name, sku, barcode, batch_number, package_size, warehouse, supplier, quantity, unit_price.
            </p>
          </div>

          <div>
            <label htmlFor="dataset-type" className="block text-xs font-medium text-slate-300 mb-1.5">
              Dataset Category
            </label>
            <select
              id="dataset-type"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-3 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="inventory">Warehouse Inventory Records</option>
              <option value="invoice">Purchase Invoices</option>
              <option value="sales_transaction">Sales Transactions</option>
              <option value="supplier">Supplier Records</option>
              <option value="warehouse">Warehouse Stock Records</option>
            </select>
          </div>

          <div>
            <label htmlFor="dataset-file" className="block text-xs font-medium text-slate-300 mb-1.5">
              Spreadsheet File (.csv, .xlsx, .xls)
            </label>
            <input
              id="dataset-file"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setDatasetFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-slate-700 file:bg-slate-900 file:text-slate-200 file:font-medium hover:file:bg-slate-800 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              {investigationId ? 'Target: Active investigation' : 'Create or select an investigation first'}
            </span>
            <button
              type="submit"
              disabled={!datasetFile || !investigationId || uploading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:opacity-40 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Importing...' : 'Upload & Match Records'}
            </button>
          </div>
        </form>

        {/* Configurable Matching Thresholds */}
        <form
          onSubmit={handleSaveConfig}
          className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Identity Reconstruction Scoring Parameters
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Adjust classification thresholds and multi-stage evidence weights.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              { key: 'verifiedThreshold', label: 'Verified Threshold (0–1)' },
              { key: 'probableThreshold', label: 'Probable Threshold (0–1)' },
              { key: 'identifierWeight', label: 'Identifier Weight' },
              { key: 'fuzzyWeight', label: 'Fuzzy Name Weight' },
              { key: 'semanticWeight', label: 'Semantic Similarity Weight' },
              { key: 'attributeWeight', label: 'Attribute Validation Weight' },
              { key: 'conflictPenalty', label: 'Conflict Penalty Multiplier' },
            ].map((item) => (
              <div key={item.key}>
                <label htmlFor={`cfg-${item.key}`} className="block text-slate-400 mb-1">
                  {item.label}
                </label>
                <input
                  id={`cfg-${item.key}`}
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={formCfg[item.key as keyof MatchingConfig]}
                  onChange={(e) =>
                    setFormCfg((prev) => ({
                      ...prev,
                      [item.key]: Number.parseFloat(e.target.value) || 0,
                    }))
                  }
                  className="w-full h-8 rounded border border-slate-700 bg-[#080D1A] px-2.5 font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            {investigationId && (
              <button
                type="button"
                disabled={rematching}
                onClick={async () => {
                  setRematching(true);
                  try {
                    await onRematch();
                  } finally {
                    setRematching(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {rematching ? 'Re-Evaluating...' : 'Re-Run Matching'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Investigations Management */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
        <h2 className="text-sm font-semibold text-slate-100 mb-3">
          Stored Investigations ({investigations.length})
        </h2>
        {investigations.length === 0 ? (
          <p className="text-xs text-slate-500">No investigations stored in SQLite database.</p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {investigations.map((inv) => (
              <div key={inv.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-medium text-slate-200">{inv.title}</div>
                  <div className="text-slate-500 mt-0.5 font-mono">
                    {inv.matchCount} records · {inv.openTasks} open tasks · Updated {inv.updatedAt.slice(0, 10)}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete investigation ${inv.title}`}
                  onClick={() => onDeleteInvestigation(inv.id)}
                  className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
