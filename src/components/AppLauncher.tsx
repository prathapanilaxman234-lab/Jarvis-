import { FormEvent, useEffect, useState } from 'react';
import { ArrowUpRight, Plus, Search, Trash2, X } from 'lucide-react';
import { AppCategory, AppTarget, DEVICE_APP_CATALOG, sanitizeSafeUrl } from '../utils/skills';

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
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        const safeUrl = sanitizeSafeUrl(item?.url, true);
        if (!safeUrl || typeof item?.displayName !== 'string') return null;
        return {
          id: String(item.id || `custom-${Date.now()}`),
          displayName: item.displayName.slice(0, 60),
          url: safeUrl,
          domain: typeof item.domain === 'string' ? item.domain.slice(0, 80) : safeUrl,
        };
      })
      .filter((item): item is CustomAppItem => item !== null);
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
    const name = appName.trim().slice(0, 60);
    let candidate = appUrl.trim();
    if (!name || !candidate) return;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
      candidate = `https://${candidate}`;
    }

    const safeUrl = sanitizeSafeUrl(candidate, true);
    if (!safeUrl) return;

    let domain = safeUrl;
    try {
      domain = new URL(safeUrl).hostname.replace(/^www\./, '') || safeUrl;
    } catch {
      // keep safeUrl
    }

    setCustomApps((prev) => [
      { id: `custom-${Date.now()}`, displayName: name, url: safeUrl, domain },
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
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps…"
            aria-label="Search apps"
            className="w-full bg-[#09090d] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded pl-8 pr-3 py-2 text-sm font-mono focus-visible:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider text-zinc-200 bg-[#09090d] border border-white/15 hover:border-[#ff2a42] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showAdd ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5 text-[#ff2a42]" />}
          <span>{showAdd ? 'Close' : 'Add App'}</span>
        </button>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-2.5 py-1 text-xs font-mono uppercase tracking-wider rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-[#ff2a42] text-white'
                : 'text-zinc-400 hover:text-zinc-100 border border-transparent hover:border-white/15'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddCustomApp}
          className="p-3.5 rounded bg-[#09090d] border border-[#ff2a42]/60 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder="App name"
            className="sm:w-40 bg-[#040406] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded px-3 py-2 text-sm focus-visible:outline-none"
          />
          <input
            type="text"
            value={appUrl}
            onChange={(e) => setAppUrl(e.target.value)}
            placeholder="URL (e.g. instagram.com)"
            className="flex-1 min-w-0 bg-[#040406] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded px-3 py-2 text-sm focus-visible:outline-none"
          />
          <button
            type="submit"
            disabled={!appName.trim() || !appUrl.trim()}
            className="px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ff2a42] hover:bg-[#e11d36] disabled:bg-zinc-900 disabled:text-zinc-600 rounded whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            Pin
          </button>
        </form>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {filteredCustom.map((app) => (
          <div
            key={app.id}
            className="group relative rounded bg-[#09090d] border border-[#ff2a42]/45 hover:border-[#ff2a42] transition-colors flex items-center"
          >
            <a
              href={app.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-0 px-3 py-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-zinc-100 truncate">
                  {app.displayName}
                </div>
                <div className="text-[11px] font-mono text-zinc-500 truncate">
                  {app.domain}
                </div>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#ff2a42] shrink-0" />
            </a>
            <button
              type="button"
              onClick={() => removeCustomApp(app.id)}
              aria-label={`Remove ${app.displayName}`}
              className="p-2 text-zinc-600 hover:text-[#ff2a42] shrink-0 cursor-pointer"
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
            className="rounded bg-[#09090d] border border-white/12 hover:border-[#ff2a42]/80 hover:bg-[#11080b] transition-colors px-3 py-3 flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#ff2a42]"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-100 truncate">
                {app.displayName}
              </div>
              <div className="text-[11px] font-mono text-zinc-500 truncate">
                {app.domain}
              </div>
            </div>
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          </a>
        ))}
      </div>

      {filteredCatalog.length === 0 && filteredCustom.length === 0 && normalizedQuery && (
        <div className="py-6 text-center">
          <a
            href={`https://play.google.com/store/search?q=${encodeURIComponent(query.trim())}&c=apps`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ff2a42] hover:bg-[#e11d36] rounded"
          >
            <span>Open &ldquo;{query.trim()}&rdquo;</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      )}
    </div>
  );
}
