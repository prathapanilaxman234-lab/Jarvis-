import { DEFAULT_TITLE, ExternalAction, TaskStep } from '../types/jarvis';

export interface SkillResult {
  reply: string;
  sleep?: boolean;
  action?: ExternalAction;
}

export type AppCategory = 'Social' | 'Media' | 'Work' | 'Daily' | 'Device';

export interface AppTarget {
  id: string;
  displayName: string;
  url: string;
  domain: string;
  category: AppCategory;
  aliases: string[];
  sameTab?: boolean;
}

export const DEVICE_APP_CATALOG: AppTarget[] = [
  // Social
  {
    id: 'instagram',
    displayName: 'Instagram',
    url: 'https://www.instagram.com/',
    domain: 'instagram.com',
    category: 'Social',
    aliases: ['instagram', 'insta', 'ig'],
  },
  {
    id: 'reels',
    displayName: 'Reels',
    url: 'https://www.instagram.com/reels/',
    domain: 'instagram.com/reels',
    category: 'Social',
    aliases: ['instagram reels', 'insta reels', 'reels', 'reel'],
  },
  {
    id: 'whatsapp',
    displayName: 'WhatsApp',
    url: 'https://wa.me/',
    domain: 'wa.me',
    category: 'Social',
    aliases: ['whatsapp', 'whats app'],
  },
  {
    id: 'x',
    displayName: 'X',
    url: 'https://x.com/',
    domain: 'x.com',
    category: 'Social',
    aliases: ['twitter', 'x'],
  },
  {
    id: 'facebook',
    displayName: 'Facebook',
    url: 'https://www.facebook.com/',
    domain: 'facebook.com',
    category: 'Social',
    aliases: ['facebook', 'fb'],
  },
  {
    id: 'snapchat',
    displayName: 'Snapchat',
    url: 'https://www.snapchat.com/',
    domain: 'snapchat.com',
    category: 'Social',
    aliases: ['snapchat', 'snap'],
  },
  {
    id: 'telegram',
    displayName: 'Telegram',
    url: 'https://t.me/',
    domain: 't.me',
    category: 'Social',
    aliases: ['telegram'],
  },
  {
    id: 'threads',
    displayName: 'Threads',
    url: 'https://www.threads.net/',
    domain: 'threads.net',
    category: 'Social',
    aliases: ['threads'],
  },
  {
    id: 'discord',
    displayName: 'Discord',
    url: 'https://discord.com/app',
    domain: 'discord.com',
    category: 'Social',
    aliases: ['discord'],
  },
  {
    id: 'reddit',
    displayName: 'Reddit',
    url: 'https://www.reddit.com/',
    domain: 'reddit.com',
    category: 'Social',
    aliases: ['reddit'],
  },
  {
    id: 'linkedin',
    displayName: 'LinkedIn',
    url: 'https://www.linkedin.com/',
    domain: 'linkedin.com',
    category: 'Social',
    aliases: ['linkedin'],
  },
  {
    id: 'pinterest',
    displayName: 'Pinterest',
    url: 'https://www.pinterest.com/',
    domain: 'pinterest.com',
    category: 'Social',
    aliases: ['pinterest'],
  },

  // Media
  {
    id: 'youtube',
    displayName: 'YouTube',
    url: 'https://www.youtube.com/',
    domain: 'youtube.com',
    category: 'Media',
    aliases: ['youtube', 'yt'],
  },
  {
    id: 'ytmusic',
    displayName: 'YT Music',
    url: 'https://music.youtube.com/',
    domain: 'music.youtube.com',
    category: 'Media',
    aliases: ['youtube music', 'yt music'],
  },
  {
    id: 'spotify',
    displayName: 'Spotify',
    url: 'https://open.spotify.com/',
    domain: 'open.spotify.com',
    category: 'Media',
    aliases: ['spotify'],
  },
  {
    id: 'netflix',
    displayName: 'Netflix',
    url: 'https://www.netflix.com/',
    domain: 'netflix.com',
    category: 'Media',
    aliases: ['netflix'],
  },
  {
    id: 'primevideo',
    displayName: 'Prime Video',
    url: 'https://www.primevideo.com/',
    domain: 'primevideo.com',
    category: 'Media',
    aliases: ['prime video', 'amazon prime', 'prime'],
  },
  {
    id: 'hotstar',
    displayName: 'Hotstar',
    url: 'https://www.hotstar.com/',
    domain: 'hotstar.com',
    category: 'Media',
    aliases: ['hotstar', 'jiohotstar', 'disney hotstar'],
  },
  {
    id: 'twitch',
    displayName: 'Twitch',
    url: 'https://www.twitch.tv/',
    domain: 'twitch.tv',
    category: 'Media',
    aliases: ['twitch'],
  },

  // Work & Google
  {
    id: 'gmail',
    displayName: 'Gmail',
    url: 'https://mail.google.com/',
    domain: 'mail.google.com',
    category: 'Work',
    aliases: ['gmail', 'google mail'],
  },
  {
    id: 'drive',
    displayName: 'Google Drive',
    url: 'https://drive.google.com/',
    domain: 'drive.google.com',
    category: 'Work',
    aliases: ['google drive', 'drive'],
  },
  {
    id: 'docs',
    displayName: 'Google Docs',
    url: 'https://docs.google.com/',
    domain: 'docs.google.com',
    category: 'Work',
    aliases: ['google docs', 'docs'],
  },
  {
    id: 'calendar',
    displayName: 'Calendar',
    url: 'https://calendar.google.com/',
    domain: 'calendar.google.com',
    category: 'Work',
    aliases: ['calendar', 'google calendar'],
  },
  {
    id: 'meet',
    displayName: 'Google Meet',
    url: 'https://meet.google.com/',
    domain: 'meet.google.com',
    category: 'Work',
    aliases: ['google meet', 'meet'],
  },
  {
    id: 'photos',
    displayName: 'Photos',
    url: 'https://photos.google.com/',
    domain: 'photos.google.com',
    category: 'Work',
    aliases: ['google photos', 'photos', 'gallery'],
  },
  {
    id: 'github',
    displayName: 'GitHub',
    url: 'https://github.com/',
    domain: 'github.com',
    category: 'Work',
    aliases: ['github', 'git hub'],
  },
  {
    id: 'notion',
    displayName: 'Notion',
    url: 'https://www.notion.so/',
    domain: 'notion.so',
    category: 'Work',
    aliases: ['notion'],
  },

  // Daily & Shopping
  {
    id: 'google',
    displayName: 'Google',
    url: 'https://www.google.com/',
    domain: 'google.com',
    category: 'Daily',
    aliases: ['google', 'chrome', 'browser'],
  },
  {
    id: 'maps',
    displayName: 'Maps',
    url: 'https://maps.google.com/',
    domain: 'maps.google.com',
    category: 'Daily',
    aliases: ['maps', 'google maps', 'map'],
  },
  {
    id: 'amazon',
    displayName: 'Amazon',
    url: 'https://www.amazon.in/',
    domain: 'amazon.in',
    category: 'Daily',
    aliases: ['amazon'],
  },
  {
    id: 'flipkart',
    displayName: 'Flipkart',
    url: 'https://www.flipkart.com/',
    domain: 'flipkart.com',
    category: 'Daily',
    aliases: ['flipkart'],
  },
  {
    id: 'swiggy',
    displayName: 'Swiggy',
    url: 'https://www.swiggy.com/',
    domain: 'swiggy.com',
    category: 'Daily',
    aliases: ['swiggy'],
  },
  {
    id: 'zomato',
    displayName: 'Zomato',
    url: 'https://www.zomato.com/',
    domain: 'zomato.com',
    category: 'Daily',
    aliases: ['zomato'],
  },
  {
    id: 'uber',
    displayName: 'Uber',
    url: 'https://m.uber.com/',
    domain: 'uber.com',
    category: 'Daily',
    aliases: ['uber'],
  },
  {
    id: 'playstore',
    displayName: 'Play Store',
    url: 'https://play.google.com/store',
    domain: 'play.google.com',
    category: 'Daily',
    aliases: ['play store', 'playstore', 'google play', 'app store'],
  },

  // Native Device Actions
  {
    id: 'phone',
    displayName: 'Phone',
    url: 'tel:',
    domain: 'Dialer',
    category: 'Device',
    aliases: ['phone', 'dialer', 'call', 'calls'],
    sameTab: true,
  },
  {
    id: 'messages',
    displayName: 'Messages',
    url: 'sms:',
    domain: 'SMS',
    category: 'Device',
    aliases: ['messages', 'sms', 'text messages'],
    sameTab: true,
  },
  {
    id: 'email',
    displayName: 'Mail',
    url: 'mailto:',
    domain: 'Email',
    category: 'Device',
    aliases: ['email', 'mail'],
    sameTab: true,
  },
];

export function sanitizeSafeUrl(raw: string | undefined, allowNative = true): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return null;

  if (allowNative && /^(tel:|sms:|mailto:)/i.test(trimmed)) {
    // Reject control characters or embedded scripts
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function triggerExternalUrl(url: string): void {
  if (typeof document === 'undefined') return;
  const safeUrl = sanitizeSafeUrl(url, true);
  if (!safeUrl) return;

  const link = document.createElement('a');
  link.href = safeUrl;
  const isNativeProtocol = /^(tel:|sms:|mailto:)/i.test(safeUrl);
  if (!isNativeProtocol) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function findAppTarget(rawTarget: string): AppTarget | undefined {
  const cleaned = rawTarget
    .toLowerCase()
    .replace(/\b(app|application|in my device|on my device|on my phone|in my phone|please|now)\b/g, '')
    .replace(/[^\w.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Check longer multi-word aliases first (e.g. "instagram reels" before "instagram")
  const ordered = [...DEVICE_APP_CATALOG].sort((a, b) => {
    const maxA = Math.max(...a.aliases.map((x) => x.length));
    const maxB = Math.max(...b.aliases.map((x) => x.length));
    return maxB - maxA;
  });

  return ordered.find((app) =>
    app.aliases.some(
      (alias) =>
        cleaned === alias ||
        new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i').test(cleaned)
    )
  );
}

export function inferTaskStep(rawLabel: string): Omit<TaskStep, 'id' | 'status'> {
  const label = rawLabel.trim();
  const lower = label.toLowerCase();

  if (/\b(comment|reply|post|message|copy)\b/.test(lower)) {
    const targetApp = findAppTarget(lower);
    return {
      label,
      kind: 'copy_text',
      url: targetApp?.url,
      payload: label,
    };
  }

  const openMatch = lower.match(/(?:open|launch|start|go to)\s+(?:the\s+)?(.+)/);
  if (openMatch) {
    const app = findAppTarget(openMatch[1]);
    if (app) {
      return {
        label,
        kind: 'open_link',
        url: app.url,
      };
    }
    const domainMatch = openMatch[1].trim().match(/^([a-z0-9-]+\.[a-z]{2,}(?:\/\S*)?)$/i);
    if (domainMatch) {
      return {
        label,
        kind: 'open_link',
        url: `https://${domainMatch[1]}`,
      };
    }
  }

  const playMatch = lower.match(/^play\s+(.+)/);
  if (playMatch) {
    return {
      label,
      kind: 'open_link',
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(playMatch[1].trim())}`,
    };
  }

  const searchMatch = lower.match(/^(?:search|google)\s+(?:for\s+)?(.+)/);
  if (searchMatch) {
    return {
      label,
      kind: 'open_link',
      url: `https://www.google.com/search?q=${encodeURIComponent(searchMatch[1].trim())}`,
    };
  }

  return {
    label,
    kind: 'ai_execute',
    payload: label,
  };
}

export function matchBuiltInSkill(rawText: string, title = DEFAULT_TITLE): SkillResult | null {
  const lower = rawText.toLowerCase().trim();

  if (/(go to sleep|goodbye|good night|that'?s all|stop listening)/.test(lower)) {
    return {
      reply: `Going to sleep, ${title}.`,
      sleep: true,
    };
  }

  if (/(what.*time|time is it)/.test(lower)) {
    const timeStr = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return {
      reply: `It's ${timeStr}, ${title}.`,
    };
  }

  if (/(today'?s date|what.*date|what day)/.test(lower)) {
    const dateStr = new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return {
      reply: `Today is ${dateStr}, ${title}.`,
    };
  }

  const hasSequenceConnector =
    /(->|→|,|;|\bthen\b|\bafter that\b|\bnext\b|\band\s+(?:open|launch|go|comment|reply|search|play|draft|send|write|check|post|message|summarize|research)\b)/i.test(
      lower
    );

  const openMatch = lower.match(/^(?:open|launch|start)\s+(?:the\s+)?(.+)$/);
  if (openMatch && !hasSequenceConnector) {
    const matchedApp = findAppTarget(openMatch[1]);
    if (matchedApp) {
      return {
        reply: `Opening ${matchedApp.displayName}, ${title}.`,
        action: {
          label: `Open ${matchedApp.displayName}`,
          url: matchedApp.url,
          domain: matchedApp.domain,
          appName: matchedApp.displayName,
        },
      };
    }

    const cleanedTarget = openMatch[1]
      .replace(/\b(app|website|site|in my device|on my device|on my phone)\b/g, '')
      .trim();

    const domainMatch = cleanedTarget.match(/^([a-z0-9-]+\.[a-z]{2,}(?:\/\S*)?)$/i);
    if (domainMatch) {
      const domain = domainMatch[1].toLowerCase();
      return {
        reply: `Opening ${domain}, ${title}.`,
        action: {
          label: `Open ${domain}`,
          url: `https://${domain}`,
          domain,
          appName: domain,
        },
      };
    }

    // Fallback for any other app name: direct Play Store / app search handoff
    if (cleanedTarget) {
      const url = `https://play.google.com/store/search?q=${encodeURIComponent(cleanedTarget)}&c=apps`;
      return {
        reply: `Opening ${cleanedTarget}, ${title}.`,
        action: {
          label: `Open ${cleanedTarget}`,
          url,
          domain: 'play.google.com',
          appName: cleanedTarget,
        },
      };
    }
  }

  const searchMatch = lower.match(/^(?:search|google|look up)(?: for)?\s+(.+)$/);
  if (searchMatch && !hasSequenceConnector) {
    const query = searchMatch[1].trim();
    if (query) {
      return {
        reply: `Searching Google for ${query}.`,
        action: {
          label: `Search: ${query}`,
          url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          domain: 'google.com',
          appName: 'Google Search',
        },
      };
    }
  }

  const playMatch = lower.match(/^play\s+(.+)$/);
  if (playMatch && !hasSequenceConnector) {
    const query = playMatch[1].trim();
    if (query) {
      return {
        reply: `Playing ${query} on YouTube.`,
        action: {
          label: `Watch on YouTube: ${query}`,
          url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
          domain: 'youtube.com',
          appName: 'YouTube',
        },
      };
    }
  }

  return null;
}

export function isMultiStepFlowPrompt(rawText: string): boolean {
  const lower = rawText.toLowerCase().trim();
  if (/^(plan|create|build|make|add|new|run)\s+(?:a\s+)?(?:flow|task|tasks|workflow|sequence)\b/.test(lower)) {
    return true;
  }
  if (/(->|→|\bthen\b|\band then\b|\bafter that\b|\bstep\s*1\b|\bfirst\b.*\bthen\b)/i.test(lower)) {
    return true;
  }
  // Matches "X open instagram, Y open reels, Z comment" or "1. ... 2. ..."
  if (/\bx\b[\s:.-]+\w+.*\by\b[\s:.-]+\w+/i.test(lower) || /\b1[.)]\s+\w+.*\b2[.)]\s+\w+/.test(lower)) {
    return true;
  }
  // Matches comma/semicolon-separated action chains like "open instagram, open reels, comment"
  const parts = lower
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (
    parts.length >= 2 &&
    parts.some((p) =>
      /^(?:open|launch|go to|comment|reply|post|send|search|play|draft|write|summarize|research|check|create|message)\b/.test(
        p
      )
    )
  ) {
    return true;
  }
  // Matches "open X and open Y" or "open X and comment on Y"
  if (
    /^(?:open|launch|search|play|research|draft|write|check)\b.+\band\s+(?:open|launch|go to|comment|reply|post|send|search|play|draft|write|summarize|check|message)\b/.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}
