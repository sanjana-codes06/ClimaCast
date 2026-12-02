import { Sprout, Car, Compass, Home, CheckCircle2, AlertTriangle } from 'lucide-react';

const DOMAIN_ICONS = {
  agriculture: Sprout,
  transportation: Car,
  tourism: Compass,
  daily: Home,
};

const STATUS_STYLES = {
  Optimal: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Clear: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Great: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Comfortable: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Advisory: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Moderate: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Plan Ahead': 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Caution: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Warning: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  Poor: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export function AdvisoryCards({ advisories }) {
  if (!advisories?.domains?.length) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {advisories.domains.map((domain) => {
        const Icon = DOMAIN_ICONS[domain.id] || Compass;
        const badgeClass =
          STATUS_STYLES[domain.status] || 'bg-slate-700/40 text-slate-300 border-slate-600';
        const isWarn = ['Warning', 'Caution', 'Poor'].includes(domain.status);

        return (
          <div
            key={domain.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-slate-800 text-sky-400">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-semibold text-slate-100">{domain.title}</h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${badgeClass}`}
                >
                  {isWarn ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  {domain.status}
                </span>
              </div>
              <ul className="space-y-1.5 text-sm text-slate-300">
                {domain.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-sky-400 mt-1">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {domain.comfortScore !== undefined && (
              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                <span className="text-slate-400">Outdoor Comfort Index</span>
                <div className="flex items-center gap-2">
                  <div className="w-24 h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-emerald-400"
                      style={{ width: `${domain.comfortScore}%` }}
                    />
                  </div>
                  <span className="font-semibold text-emerald-300">{domain.comfortScore}/100</span>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
