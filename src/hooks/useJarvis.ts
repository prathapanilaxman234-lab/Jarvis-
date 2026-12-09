import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_TITLE,
  ExternalAction,
  JarvisState,
} from '../types/jarvis';
import {
  copyToClipboard,
  matchBuiltInSkill,
  triggerExternalUrl,
} from '../utils/skills';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface AiHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

export interface RunCommandOptions {
  userInitiated?: boolean;
}

export interface CustomCommandInterceptorResult {
  reply?: string;
  action?: ExternalAction | null;
  sleep?: boolean;
  handledSilently?: boolean;
}

export interface UseJarvisOptions {
  onCustomCommand?: (
    rawText: string,
    opts?: RunCommandOptions
  ) => Promise<CustomCommandInterceptorResult | null> | CustomCommandInterceptorResult | null;
  onWakeStart?: (remainder: string) => void;
}

export function useJarvis(options?: UseJarvisOptions) {
  const [booted, setBooted] = useState(false);
  const [awake, setAwake] = useState(false);
  const [state, setState] = useState<JarvisState>('sleeping');
  const [caption, setCaption] = useState('');
  const [language, setLanguage] = useState('en-US');
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<ExternalAction | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [speechPulse, setSpeechPulse] = useState(0);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const runningRef = useRef(false);
  const speakingRef = useRef(false);
  const bootedRef = useRef(false);
  const awakeRef = useRef(false);
  const languageRef = useRef(language);
  const voiceMutedRef = useRef(voiceMuted);
  const micEnabledRef = useRef(micEnabled);
  const sleepTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const aiHistoryRef = useRef<AiHistoryTurn[]>([]);
  const mountedRef = useRef(true);
  const customInterceptorRef = useRef(options?.onCustomCommand);
  const wakeStartRef = useRef(options?.onWakeStart);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const pulseIntervalRef = useRef<number | null>(null);

  const stopAudioPlayback = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (pulseIntervalRef.current !== null) {
      window.clearInterval(pulseIntervalRef.current);
      pulseIntervalRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {
        // ignore
      }
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    speakingRef.current = false;
  }, []);

  useEffect(() => {
    customInterceptorRef.current = options?.onCustomCommand;
  }, [options?.onCustomCommand]);

  useEffect(() => {
    wakeStartRef.current = options?.onWakeStart;
  }, [options?.onWakeStart]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
    if (voiceMuted) {
      stopAudioPlayback();
    }
  }, [voiceMuted, stopAudioPlayback]);

  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  const clearSleepTimer = useCallback(() => {
    if (sleepTimerRef.current !== null) {
      window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recRef.current?.abort();
    } catch {
      // ignore
    }
    runningRef.current = false;
  }, []);

  const goToSleep = useCallback(() => {
    awakeRef.current = false;
    setAwake(false);
    clearSleepTimer();
    setState('sleeping');
    setCaption('');
  }, [clearSleepTimer]);

  const wakeUp = useCallback(() => {
    awakeRef.current = true;
    setAwake(true);
    clearSleepTimer();
    setState('listening');
    setCaption('Listening…');
  }, [clearSleepTimer]);

  const scheduleAutoSleep = useCallback(() => {
    if (!awakeRef.current) return;
    setState('listening');
    setCaption('Listening…');
    clearSleepTimer();
    sleepTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current && !speakingRef.current) {
        goToSleep();
      }
    }, 15000);
  }, [clearSleepTimer, goToSleep]);

  const hearRef = useRef<(raw: string) => void>(() => {});

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !micEnabledRef.current || runningRef.current || speakingRef.current) {
      return;
    }

    if (!recRef.current) {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = false;

      rec.onstart = () => {
        runningRef.current = true;
      };

      rec.onend = () => {
        runningRef.current = false;
        if (mountedRef.current && micEnabledRef.current && !speakingRef.current) {
          if (restartTimerRef.current !== null) {
            window.clearTimeout(restartTimerRef.current);
          }
          restartTimerRef.current = window.setTimeout(() => {
            startListening();
          }, 320);
        }
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          micEnabledRef.current = false;
          setMicEnabled(false);
          runningRef.current = false;
        }
      };

      rec.onresult = (event) => {
        const lastIndex = event.results.length - 1;
        if (lastIndex < 0) return;
        const spoken = event.results[lastIndex][0]?.transcript?.trim();
        if (spoken) {
          hearRef.current(spoken);
        }
      };

      recRef.current = rec;
    }

    recRef.current.lang = languageRef.current;
    try {
      recRef.current.start();
    } catch {
      // ignore
    }
  }, []);

  const speakFallbackDeepMale = useCallback(
    (text: string): Promise<void> => {
      return new Promise((resolve) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          resolve();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = languageRef.current;

        const langPrefix = utterance.lang.slice(0, 2).toLowerCase();
        const voices = window.speechSynthesis
          .getVoices()
          .filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
        const malePreferred =
          voices.find((v) =>
            /\b(male|david|daniel|george|mark|arthur|rishi|guy|matthew|brian|james|oliver|thomas|alex|fred|paul|en-gb-x-gbd|en-us-x-tpd|en-us-x-iom|en-us-x-iol)\b/i.test(
              v.name
            )
          ) ||
          voices.find(
            (v) =>
              !/\b(female|samantha|victoria|karen|moira|tessa|zira|hazel|heera|veena|susan|aria|jenny|ava|sfg|tpf)\b/i.test(
                v.name
              )
          ) ||
          voices[0] ||
          null;
        utterance.voice = malePreferred;
        utterance.pitch = 0.68;
        utterance.rate = 0.94;

        utterance.onboundary = () => {
          if (mountedRef.current) {
            setSpeechPulse((n) => n + 1);
          }
        };

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guardTimeout);
          resolve();
        };

        const estimatedMs = Math.max(3500, Math.min(18000, text.length * 90 + 2000));
        const guardTimeout = window.setTimeout(finish, estimatedMs);

        utterance.onend = finish;
        utterance.onerror = finish;

        try {
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utterance);
        } catch {
          finish();
        }
      });
    },
    []
  );

  const say = useCallback(
    async (text: string): Promise<void> => {
      setCaption(text);

      if (voiceMutedRef.current || typeof window === 'undefined') {
        setState('speaking');
        await new Promise<void>((resolve) => {
          window.setTimeout(() => {
            resolve();
            if (mountedRef.current) startListening();
          }, 320);
        });
        return;
      }

      stopAudioPlayback();
      speakingRef.current = true;
      stopListening();
      setState('speaking');

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      const fetchTimer = window.setTimeout(() => controller.abort(), 11000);

      let playedGeminiAudio = false;
      try {
        const res = await fetch('/api/jarvis/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text,
            language: languageRef.current,
          }),
        });

        window.clearTimeout(fetchTimer);

        if (res.ok && mountedRef.current && !voiceMutedRef.current) {
          const blob = await res.blob();
          if (blob.size > 44 && mountedRef.current && !voiceMutedRef.current) {
            const url = URL.createObjectURL(blob);
            audioUrlRef.current = url;

            if (!audioRef.current) {
              audioRef.current = new Audio();
            }
            const audio = audioRef.current;
            audio.src = url;

            await new Promise<void>((resolve) => {
              let settled = false;
              const done = () => {
                if (settled) return;
                settled = true;
                if (pulseIntervalRef.current !== null) {
                  window.clearInterval(pulseIntervalRef.current);
                  pulseIntervalRef.current = null;
                }
                if (audioUrlRef.current === url) {
                  URL.revokeObjectURL(url);
                  audioUrlRef.current = null;
                }
                resolve();
              };

              audio.onended = () => {
                playedGeminiAudio = true;
                done();
              };
              audio.onerror = done;

              pulseIntervalRef.current = window.setInterval(() => {
                if (mountedRef.current) {
                  setSpeechPulse((n) => n + 1);
                }
              }, 180);

              const playPromise = audio.play();
              if (playPromise && typeof playPromise.then === 'function') {
                playPromise
                  .then(() => {
                    playedGeminiAudio = true;
                  })
                  .catch(() => {
                    done();
                  });
              } else {
                playedGeminiAudio = true;
              }
            });
          }
        }
      } catch {
        window.clearTimeout(fetchTimer);
      }

      if (ttsAbortRef.current === controller) {
        ttsAbortRef.current = null;
      }

      if (!playedGeminiAudio && mountedRef.current && !voiceMutedRef.current && speakingRef.current) {
        await speakFallbackDeepMale(text);
      }

      speakingRef.current = false;
      if (mountedRef.current) {
        startListening();
      }
    },
    [speakFallbackDeepMale, startListening, stopAudioPlayback, stopListening]
  );

  const askGemini = useCallback(async (prompt: string): Promise<string> => {
    aiHistoryRef.current.push({ role: 'user', text: prompt });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16000);
    try {
      const response = await fetch('/api/jarvis/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          history: aiHistoryRef.current.slice(-10),
          title: DEFAULT_TITLE,
          language: languageRef.current,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!response.ok || !payload.reply) {
        aiHistoryRef.current.pop();
        return payload.error || `I couldn't reach Gemini right now, ${DEFAULT_TITLE}.`;
      }

      aiHistoryRef.current.push({ role: 'model', text: payload.reply });
      if (aiHistoryRef.current.length > 20) {
        aiHistoryRef.current = aiHistoryRef.current.slice(-10);
      }

      return payload.reply;
    } catch {
      aiHistoryRef.current.pop();
      return `Connection timed out while contacting the server, ${DEFAULT_TITLE}.`;
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  const setThinkingCaption = useCallback((text: string) => {
    if (!bootedRef.current) {
      bootedRef.current = true;
      setBooted(true);
    }
    clearSleepTimer();
    setState('thinking');
    setCaption(text);
  }, [clearSleepTimer]);

  const announce = useCallback(
    async (text: string, action?: ExternalAction | null) => {
      if (!bootedRef.current) {
        bootedRef.current = true;
        setBooted(true);
      }
      if (action !== undefined) {
        setActiveAction(action);
      }
      await say(text);
      if (!mountedRef.current) return;
      if (awakeRef.current) {
        scheduleAutoSleep();
      } else {
        setState('sleeping');
      }
    },
    [say, scheduleAutoSleep]
  );

  const runCommand = useCallback(
    async (rawText: string, cmdOptions?: RunCommandOptions) => {
      const cleaned = rawText.trim();
      if (!cleaned) return;

      if (!bootedRef.current) {
        bootedRef.current = true;
        setBooted(true);
      }
      if (!awakeRef.current) {
        wakeUp();
      }

      clearSleepTimer();
      setIsProcessing(true);
      setState('thinking');
      setCaption(`“${cleaned}”`);

      // Check built-in single-step skill synchronously first so direct clicks keep user gesture
      const directSkill = matchBuiltInSkill(cleaned, DEFAULT_TITLE);
      if (directSkill) {
        if (directSkill.action?.copyText) {
          void copyToClipboard(directSkill.action.copyText);
        }
        if (directSkill.action) {
          triggerExternalUrl(directSkill.action.url);
        }
        setActiveAction(directSkill.action ?? null);
        setIsProcessing(false);
        await say(directSkill.reply);
        if (!mountedRef.current) return;
        if (directSkill.sleep) {
          goToSleep();
        } else {
          scheduleAutoSleep();
        }
        return;
      }

      // Check async task-flow interceptor (planning, running, advancing X -> Y -> Z flows)
      const customMatch = customInterceptorRef.current
        ? await customInterceptorRef.current(cleaned, cmdOptions)
        : null;

      if (customMatch) {
        setIsProcessing(false);
        if (customMatch.handledSilently) {
          if (mountedRef.current && awakeRef.current) {
            scheduleAutoSleep();
          }
          return;
        }
        if (customMatch.action !== undefined) {
          setActiveAction(customMatch.action);
        }
        if (customMatch.reply) {
          await say(customMatch.reply);
        }
        if (!mountedRef.current) return;
        if (customMatch.sleep) {
          goToSleep();
        } else {
          scheduleAutoSleep();
        }
        return;
      }

      // Default conversational Gemini reply
      const replyText = await askGemini(cleaned);
      setActiveAction(null);
      setIsProcessing(false);
      await say(replyText);

      if (!mountedRef.current) return;
      scheduleAutoSleep();
    },
    [askGemini, clearSleepTimer, goToSleep, say, scheduleAutoSleep, wakeUp]
  );

  useEffect(() => {
    hearRef.current = (raw: string) => {
      const lower = raw.toLowerCase();
      if (!awakeRef.current) {
        if (!/\bjarvis\b/i.test(lower)) return;
        const remainder = raw.replace(/^.*?\bjarvis\b[,.!?]?\s*/i, '').trim();

        if (!bootedRef.current) {
          bootedRef.current = true;
          setBooted(true);
          wakeUp();
          if (wakeStartRef.current) {
            wakeStartRef.current(remainder);
            return;
          }
        } else {
          wakeUp();
        }

        if (remainder) {
          void runCommand(remainder, { userInitiated: false });
        } else {
          void say(`Yes, ${DEFAULT_TITLE}?`).then(() => {
            if (mountedRef.current) scheduleAutoSleep();
          });
        }
        return;
      }
      void runCommand(raw, { userInitiated: false });
    };
  }, [runCommand, say, scheduleAutoSleep, wakeUp]);

  const finishWakeBoot = useCallback(
    async (pendingRemainder?: string) => {
      if (!bootedRef.current) {
        bootedRef.current = true;
        setBooted(true);
      }
      wakeUp();
      startListening();

      if (pendingRemainder && pendingRemainder.trim()) {
        await runCommand(pendingRemainder.trim(), { userInitiated: false });
        return;
      }

      const hour = new Date().getHours();
      const greeting =
        hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
      await say(`${greeting}, ${DEFAULT_TITLE}. JARVIS is online and ready.`);
      if (!mountedRef.current) return;
      scheduleAutoSleep();
    },
    [runCommand, say, scheduleAutoSleep, startListening, wakeUp]
  );

  const powerOn = useCallback(async () => {
    await finishWakeBoot();
  }, [finishWakeBoot]);

  const handleBotInteract = useCallback(() => {
    if (!bootedRef.current) {
      void powerOn();
      return;
    }

    if (speakingRef.current) {
      stopAudioPlayback();
      wakeUp();
      startListening();
      return;
    }

    if (!awakeRef.current) {
      wakeUp();
      void say(`Yes, ${DEFAULT_TITLE}?`).then(() => {
        if (mountedRef.current) scheduleAutoSleep();
      });
    } else {
      goToSleep();
    }
  }, [goToSleep, powerOn, say, scheduleAutoSleep, startListening, stopAudioPlayback, wakeUp]);

  const toggleAwake = useCallback(() => {
    if (!bootedRef.current) {
      void powerOn();
      return;
    }
    if (awakeRef.current) {
      stopAudioPlayback();
      goToSleep();
    } else {
      wakeUp();
      void say(`Yes, ${DEFAULT_TITLE}?`).then(() => {
        if (mountedRef.current) scheduleAutoSleep();
      });
    }
  }, [goToSleep, powerOn, say, scheduleAutoSleep, stopAudioPlayback, wakeUp]);

  const changeLanguage = useCallback(
    (nextLang: string) => {
      setLanguage(nextLang);
      languageRef.current = nextLang;
      if (micEnabledRef.current) {
        stopListening();
        window.setTimeout(() => {
          if (mountedRef.current) startListening();
        }, 150);
      }
    },
    [startListening, stopListening]
  );

  const toggleMic = useCallback(() => {
    if (!speechSupported) return;
    setMicNotice(null);
    setMicEnabled((prev) => {
      const next = !prev;
      micEnabledRef.current = next;
      if (next) {
        startListening();
      } else {
        stopListening();
      }
      return next;
    });
  }, [speechSupported, startListening, stopListening]);

  const toggleVoiceMuted = useCallback(() => {
    setVoiceMuted((prev) => !prev);
  }, []);

  // Auto-start passive "Hey Jarvis" wake-word listener immediately on load (plus gesture retry)
  useEffect(() => {
    mountedRef.current = true;
    startListening();

    const unlockMic = () => {
      if (mountedRef.current && micEnabledRef.current && !runningRef.current && !speakingRef.current) {
        startListening();
      }
    };
    window.addEventListener('pointerdown', unlockMic, { passive: true });
    window.addEventListener('keydown', unlockMic, { passive: true });

    const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
    if (synth) {
      synth.getVoices();
      const handleVoicesChanged = () => {
        synth.getVoices();
      };
      synth.addEventListener?.('voiceschanged', handleVoicesChanged);
      return () => {
        mountedRef.current = false;
        window.removeEventListener('pointerdown', unlockMic);
        window.removeEventListener('keydown', unlockMic);
        clearSleepTimer();
        stopListening();
        stopAudioPlayback();
        synth.removeEventListener?.('voiceschanged', handleVoicesChanged);
      };
    }

    return () => {
      mountedRef.current = false;
      window.removeEventListener('pointerdown', unlockMic);
      window.removeEventListener('keydown', unlockMic);
      clearSleepTimer();
      stopListening();
      stopAudioPlayback();
    };
  }, [clearSleepTimer, startListening, stopAudioPlayback, stopListening]);

  return {
    booted,
    awake,
    state,
    caption,
    language,
    voiceMuted,
    micEnabled,
    micNotice,
    speechSupported,
    activeAction,
    isProcessing,
    speechPulse,
    powerOn,
    finishWakeBoot,
    handleBotInteract,
    toggleAwake,
    runCommand,
    announce,
    setThinkingCaption,
    changeLanguage,
    toggleMic,
    toggleVoiceMuted,
  };
}
