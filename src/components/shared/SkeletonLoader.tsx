export function SkeletonLoader({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading data">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 rounded-lg border border-slate-800/80 bg-[#0F172A] p-4"
          >
            <div className="h-3 w-24 bg-slate-800 rounded" />
            <div className="mt-4 h-6 w-16 bg-slate-800 rounded" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4 space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-10 w-full bg-slate-800/70 rounded" />
        ))}
      </div>
    </div>
  );
}
