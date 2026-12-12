import { useEffect, useState } from 'react';
import { FilePlus2, X } from 'lucide-react';
import type { EvidenceSupplementInput, ProductMatchCandidate } from '../../types/recall';

interface EvidenceSupplementModalProps {
  match: ProductMatchCandidate | null;
  onClose: () => void;
  onSubmit: (matchId: string, body: EvidenceSupplementInput) => Promise<void>;
}

export function EvidenceSupplementModal({
  match,
  onClose,
  onSubmit,
}: EvidenceSupplementModalProps) {
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [modelNumber, setModelNumber] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [packageSize, setPackageSize] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [brand, setBrand] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [evidenceSource, setEvidenceSource] = useState('');
  const [notes, setNotes] = useState('');
  const [reviewer, setReviewer] = useState('Lead Compliance Investigator');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!match) return;
    setSku(match.recordSku || '');
    setBarcode(match.recordBarcode || '');
    setModelNumber(match.recordModelNumber || '');
    setBatchNumber(match.recordBatchNumber || '');
    setPackageSize(match.recordPackageSize || '');
    setManufacturer(match.recordManufacturer || '');
    setBrand(match.recordBrand || '');
    setSupplierName(
      match.supplierName && match.supplierName !== 'Unspecified Supplier' ? match.supplierName : ''
    );
    setEvidenceSource('');
    setNotes('');
    setError(null);
  }, [match]);

  if (!match) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceSource.trim()) {
      setError('Evidence source reference (e.g., Supplier CoA #441, Warehouse Barcode Scan) is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(match.id, {
        sku: sku.trim(),
        barcode: barcode.trim(),
        modelNumber: modelNumber.trim(),
        batchNumber: batchNumber.trim(),
        packageSize: packageSize.trim(),
        manufacturer: manufacturer.trim(),
        brand: brand.trim(),
        supplierName: supplierName.trim(),
        evidenceSource: evidenceSource.trim(),
        notes: notes.trim(),
        reviewer: reviewer.trim() || 'Lead Compliance Investigator',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update record evidence.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supplement-evidence-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-800 bg-[#0F172A] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div>
            <h2
              id="supplement-evidence-title"
              className="text-sm font-semibold text-slate-100 flex items-center gap-2"
            >
              <FilePlus2 className="w-4 h-4 text-cyan-400" />
              Update Investigation With New Evidence
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              {match.recordProductName} · {match.sourceFile} ({match.sourceRowRef})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence update modal"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-sku" className="block text-xs font-medium text-slate-300 mb-1">
                SKU
              </label>
              <input
                id="ev-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. SKU-ALM-104"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-gtin" className="block text-xs font-medium text-slate-300 mb-1">
                Barcode / GTIN
              </label>
              <input
                id="ev-gtin"
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="e.g. 08901234560104"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-batch" className="block text-xs font-medium text-slate-300 mb-1">
                Batch / Lot Number
              </label>
              <input
                id="ev-batch"
                type="text"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="e.g. LOT-2026-104"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-model" className="block text-xs font-medium text-slate-300 mb-1">
                Model Number
              </label>
              <input
                id="ev-model"
                type="text"
                value={modelNumber}
                onChange={(e) => setModelNumber(e.target.value)}
                placeholder="e.g. VV-ALM-1000"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-size" className="block text-xs font-medium text-slate-300 mb-1">
                Package Size
              </label>
              <input
                id="ev-size"
                type="text"
                value={packageSize}
                onChange={(e) => setPackageSize(e.target.value)}
                placeholder="e.g. 1L"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-mfg" className="block text-xs font-medium text-slate-300 mb-1">
                Manufacturer
              </label>
              <input
                id="ev-mfg"
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="e.g. Verdant Valley Foods Inc."
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-brand" className="block text-xs font-medium text-slate-300 mb-1">
                Brand
              </label>
              <input
                id="ev-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. ABC Organics"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-supplier" className="block text-xs font-medium text-slate-300 mb-1">
                Supplier Name
              </label>
              <input
                id="ev-supplier"
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g. Cascade Natural Supply"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-source" className="block text-xs font-medium text-slate-300 mb-1">
                Evidence Source Reference <span className="text-rose-400">*</span>
              </label>
              <input
                id="ev-source"
                type="text"
                required
                value={evidenceSource}
                onChange={(e) => setEvidenceSource(e.target.value)}
                placeholder="e.g. Supplier Packing Slip #PS-4421"
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-reviewer" className="block text-xs font-medium text-slate-300 mb-1">
                Submitted By
              </label>
              <input
                id="ev-reviewer"
                type="text"
                value={reviewer}
                onChange={(e) => setReviewer(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ev-notes" className="block text-xs font-medium text-slate-300 mb-1">
              Investigation Update Notes
            </label>
            <textarea
              id="ev-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize verified carton scan, lot sheet, or invoice confirmation..."
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Re-Evaluating Investigation...' : 'Save Evidence & Re-Evaluate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
