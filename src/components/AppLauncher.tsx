import { FormEvent, useEffect, useState } from 'react';
import { ArrowUpRight, Plus, Search, Trash2, X } from 'lucide-react';
import { AppCategory, AppTarget, DEVICE_APP_CATALOG } from '../utils/skills';

const CUSTOM_APPS_KEY = 'jarvis_custom_apps_v1';
const CATEGORIES: Array<'All' | AppCategory> = ['All', 'Social', 'Media', 'Work', 'Daily', 'Device'];

interface CustomAppItem {
  id: string;
  displayName: string;
  url: string;
  domain: string;
}

function loadCustomApps(): CustomAppItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_APPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomAppItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AppLauncher() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | AppCategory>('All');
  const [customApps, setCustomApps] = useState<CustomAppItem[]>(loadCustomApps);
  const [showAdd, setShowAdd] = useState(false);
  const [appName, setAppName] = useState('');
  const [appUrl, setAppUrl] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_APPS_KEY, JSON.stringify(customApps));
    } catch {
      // ignore storage errors
    }
  }, [customApps]);

  const handleAddCustomApp = (e: FormEvent) => {
    e.preventDefault();
    const name = appName.trim();
    let url = appUrl.trim();
    if (!name || !url) return;
    if (!/^(https?:\/\/|tel:|sms:|mailto:)/i.test(url)) {
      url = `https://${url}`;
    }

    let domain = url;
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // keep raw
    }

    setCustomApps((prev) => [
      { id: `custom-${Date.now()}`, displayName: name, url, domain },
      ...prev,
    ]);
    setAppName('');
    setAppUrl('');
    setShowAdd(false);
  };

  const removeCustomApp = (id: string) => {
    setCustomApps((prev) => prev.filter((item) => item.id !== id));
  };

  const normalizedQuery = query.trim().toLowerCase();

  const filteredCatalog: AppTarget[] = DEVICE_APP_CATALOG.filter((app) => {
    const matchesCat = category === 'All' || app.category === category;
    const matchesQuery =
      !normalizedQuery ||
      app.displayName.toLowerCase().includes(normalizedQuery) ||
      app.aliases.some((a) => a.includes(normalizedQuery));
    return matchesCat && matchesQuery;
  });

  const filteredCustom = customApps.filter(
    (app) =>
      category === 'All' &&
      (!normalizedQuery || app.displayName.toLowerCase().includes(normalizedQuery))
  );

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
      {/* Search + Add Custom App Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps…"
            aria-label="Search apps"
            className="w-full bg-[#060B13] text-slate-100 placeholder:text-slate-500 border border-slate-800 focus:border-cyan-500/60 rounded-lg pl-8 pr-3 py-2 text-sm focus-visible:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#060B13] border border-slate-800 hover:border-cyan-500/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showAdd ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5 text-cyan-400" />}
          <span>{showAdd ? 'Close' : 'Add App'}</span>
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Add Custom App Form */}
      {showAdd && (
        <form
          onSubmit={handleAddCustomApp}
          className="p-3.5 rounded-xl bg-[#060B13] border border-cyan-500/40 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder="App name"
            className="sm:w-40 bg-[#0A101B] text-slate-100 placeholder:text-slate-500 border border-slate-700 focus:border-cyan-500/70 rounded-lg px-3 py-2 text-sm focus-visible:outline-none"
          />
          <input
            type="text"
            value={appUrl}
            onChange={(e) => setAppUrl(e.target.value)}
            placeholder="URL (e.g. instagram.com)"
            className="flex-1 min-w-0 bg-[#0A101B] text-slate-100 placeholder:text-slate-500 border border-slate-700 focus:border-cyan-500/70 rounded-lg px-3 py-2 text-sm focus-visible:outline-none"
          />
          <button
            type="submit"
            disabled={!appName.trim() || !appUrl.trim()}
            className="px-4 py-2 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            Pin
          </button>
        </form>
      )}

      {/* Direct Launch App Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {filteredCustom.map((app) => (
          <div
            key={app.id}
            className="group relative rounded-lg bg-[#060B13] border border-cyan-500/35 hover:border-cyan-400/70 transition-colors flex items-center"
          >
            <a
              href={app.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-0 px-3 py-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-100 truncate">
                  {app.displayName}
                </div>
                <div className="text-[11px] font-mono text-slate-500 truncate">
                  {app.domain}
                </div>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            </a>
            <button
              type="button"
              onClick={() => removeCustomApp(app.id)}
              aria-label={`Remove ${app.displayName}`}
              className="p-2 text-slate-600 hover:text-rose-400 shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}

        {filteredCatalog.map((app) => (
          <a
            key={app.id}
            href={app.url}
            target={app.sameTab ? undefined : '_blank'}
            rel={app.sameTab ? undefined : 'noopener noreferrer'}
            className="rounded-lg bg-[#060B13] border border-slate-800 hover:border-cyan-500/60 hover:bg-[#0D1626] transition-colors px-3 py-3 flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-100 truncate">
                {app.displayName}
              </div>
              <div className="text-[11px] font-mono text-slate-500 truncate">
                {app.domain}
              </div>
            </div>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          </a>
        ))}
      </div>

      {filteredCatalog.length === 0 && filteredCustom.length === 0 && normalizedQuery && (
        <div className="py-6 text-center">
          <a
            href={`https://play.google.com/store/search?q=${encodeURIComponent(query.trim())}&c=apps`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 rounded-lg"
          >
            <span>Open &ldquo;{query.trim()}&rdquo; via Play Store</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      )}
    </div>
  );
}
