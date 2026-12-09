import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

export type HandGestureType =
  | 'idle'
  | 'point'
  | 'pinch'
  | 'scroll'
  | 'palm'
  | 'victory'
  | 'fist';

export type HandTrackingStatus = 'off' | 'loading' | 'active' | 'error';

export interface AirCursorState {
  x: number;
  y: number;
  visible: boolean;
  pinching: boolean;
  hoverLabel: string | null;
}

export interface PinchRipple {
  id: number;
  x: number;
  y: number;
}

export interface UseHandGesturesOptions {
  onPalmGesture?: () => void;
  onCycleView?: () => void;
  onFistGesture?: () => void;
}

const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function getInteractiveTarget(x: number, y: number): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const stack = document.elementsFromPoint(x, y);
  for (const el of stack) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.dataset.gestureIgnore === 'true') continue;
    const interactive = el.closest(
      'button:not(:disabled), a[href], select:not(:disabled), input:not(:disabled), textarea:not(:disabled), [role="button"]'
    );
    if (interactive instanceof HTMLElement && interactive.dataset.gestureIgnore !== 'true') {
      return interactive;
    }
  }
  return null;
}

function getElementLabel(el: HTMLElement | null): string | null {
  if (!el) return null;
  const aria = el.getAttribute('aria-label')?.trim();
  const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const raw = text || aria || el.tagName;
  return raw.length > 22 ? `${raw.slice(0, 21)}…` : raw;
}

function findScrollableContainer(x: number, y: number): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const stack = document.elementsFromPoint(x, y);
  for (const el of stack) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.dataset.gestureIgnore === 'true') continue;
    const style = window.getComputedStyle(el);
    if (
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight + 8
    ) {
      return el;
    }
  }
  return null;
}

function triggerElementAction(target: HTMLElement): void {
  if (target instanceof HTMLSelectElement) {
    if (target.options.length > 0) {
      const nextIndex = (target.selectedIndex + 1) % target.options.length;
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        'value'
      )?.set;
      const nextVal = target.options[nextIndex].value;
      if (nativeSetter) {
        nativeSetter.call(target, nextVal);
      } else {
        target.value = nextVal;
      }
      target.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return;
  }

  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    target.focus();
    return;
  }

  target.click();
}

export function useHandGestures(options?: UseHandGesturesOptions) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<HandTrackingStatus>('off');
  const [error, setError] = useState<string | null>(null);
  const [gesture, setGesture] = useState<HandGestureType>('idle');
  const [cursor, setCursor] = useState<AirCursorState>({
    x: 0,
    y: 0,
    visible: false,
    pinching: false,
    hoverLabel: null,
  });
  const [pinchRipple, setPinchRipple] = useState<PinchRipple | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const hoveredElRef = useRef<HTMLElement | null>(null);
  const smoothPosRef = useRef<{ x: number; y: number; initialized: boolean }>({
    x: 0,
    y: 0,
    initialized: false,
  });
  const pinchingRef = useRef(false);
  const lastClickTsRef = useRef(0);
  const lastScrollYRef = useRef<number | null>(null);
  const heldMacroRef = useRef<{ kind: 'palm' | 'victory' | 'fist' | null; since: number }>({
    kind: null,
    since: 0,
  });
  const lastMacroTsRef = useRef(0);
  const lastGestureUiRef = useRef<HandGestureType>('idle');

  const callbacksRef = useRef(options);
  useEffect(() => {
    callbacksRef.current = options;
  }, [options]);

  const clearHoverTarget = useCallback(() => {
    if (hoveredElRef.current) {
      hoveredElRef.current.removeAttribute('data-gesture-hover');
      hoveredElRef.current = null;
    }
  }, []);

  const stopTracking = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    clearHoverTarget();
    smoothPosRef.current.initialized = false;
    pinchingRef.current = false;
    lastScrollYRef.current = null;
    heldMacroRef.current = { kind: null, since: 0 };
    lastGestureUiRef.current = 'idle';
    setGesture('idle');
    setCursor((prev) => ({ ...prev, visible: false, pinching: false, hoverLabel: null }));
  }, [clearHoverTarget]);

  const disable = useCallback(() => {
    setEnabled(false);
    setStatus('off');
    setError(null);
    stopTracking();
  }, [stopTracking]);

  const toggleEnabled = useCallback(() => {
    setEnabled((prev) => {
      if (prev) {
        setStatus('off');
        setError(null);
        stopTracking();
        return false;
      }
      setError(null);
      return true;
    });
  }, [stopTracking]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;

    const init = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setError('Camera access is not supported in this browser.');
        return;
      }

      setStatus('loading');
      setError(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        if (!landmarkerRef.current) {
          const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm');
          try {
            landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: HAND_MODEL_URL,
                delegate: 'GPU',
              },
              runningMode: 'VIDEO',
              numHands: 1,
              minHandDetectionConfidence: 0.58,
              minHandPresenceConfidence: 0.55,
              minTrackingConfidence: 0.55,
            });
          } catch {
            // Fallback to CPU delegate if WebGL GPU is unavailable
            landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: HAND_MODEL_URL,
                delegate: 'CPU',
              },
              runningMode: 'VIDEO',
              numHands: 1,
              minHandDetectionConfidence: 0.58,
              minHandPresenceConfidence: 0.55,
              minTrackingConfidence: 0.55,
            });
          }
        }

        if (cancelled) return;
        setStatus('active');

        let lastVideoTime = -1;

        const loop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const landmarker = landmarkerRef.current;

          if (v && landmarker && v.readyState >= 2 && v.currentTime !== lastVideoTime) {
            lastVideoTime = v.currentTime;
            const now = performance.now();
            const result = landmarker.detectForVideo(v, now);
            const hand = result.landmarks?.[0] ?? null;

            if (!hand) {
              clearHoverTarget();
              pinchingRef.current = false;
              lastScrollYRef.current = null;
              heldMacroRef.current = { kind: null, since: 0 };
              if (lastGestureUiRef.current !== 'idle') {
                lastGestureUiRef.current = 'idle';
                setGesture('idle');
              }
              setCursor((prev) =>
                prev.visible ? { ...prev, visible: false, pinching: false, hoverLabel: null } : prev
              );
            } else {
              const palmSize = Math.max(0.06, dist2D(hand[5], hand[17]));
              const thumbTip = hand[4];
              const indexTip = hand[8];
              const middleTip = hand[12];
              const ringTip = hand[16];
              const pinkyTip = hand[20];

              const indexUp = indexTip.y < hand[6].y - 0.015;
              const middleUp = middleTip.y < hand[10].y - 0.015;
              const ringUp = ringTip.y < hand[14].y - 0.015;
              const pinkyUp = pinkyTip.y < hand[18].y - 0.015;
              const thumbOut = dist2D(thumbTip, hand[5]) > palmSize * 0.62;

              const pinchRatio = dist2D(thumbTip, indexTip) / palmSize;
              const isPinchingNow = pinchingRef.current
                ? pinchRatio < 0.56
                : pinchRatio < 0.41;

              // Classify macro vs pointer gesture
              const allFingersOpen = indexUp && middleUp && ringUp && pinkyUp && thumbOut && !isPinchingNow;
              const allFingersClosed = !indexUp && !middleUp && !ringUp && !pinkyUp && !isPinchingNow;
              const twoFingerUp = indexUp && middleUp && !ringUp && !pinkyUp && !isPinchingNow;
              const fingerSpread = dist2D(indexTip, middleTip) / palmSize;
              const isVictoryV = twoFingerUp && fingerSpread > 0.52;
              const isScrollPair = twoFingerUp && fingerSpread <= 0.52;

              // Map index fingertip into viewport with comfortable inner active margins (0.12..0.88)
              const normX = clamp01((1 - indexTip.x - 0.12) / 0.76);
              const normY = clamp01((indexTip.y - 0.12) / 0.76);
              const rawX = normX * window.innerWidth;
              const rawY = normY * window.innerHeight;

              if (!smoothPosRef.current.initialized) {
                smoothPosRef.current = { x: rawX, y: rawY, initialized: true };
              } else {
                const alpha = 0.34;
                smoothPosRef.current.x += (rawX - smoothPosRef.current.x) * alpha;
                smoothPosRef.current.y += (rawY - smoothPosRef.current.y) * alpha;
              }

              const cx = smoothPosRef.current.x;
              const cy = smoothPosRef.current.y;

              let currentGesture: HandGestureType = 'point';

              // Handle macro hold gestures (Open Palm / Victory V / Closed Fist)
              const macroCandidate: 'palm' | 'victory' | 'fist' | null = allFingersOpen
                ? 'palm'
                : isVictoryV
                ? 'victory'
                : allFingersClosed
                ? 'fist'
                : null;

              if (macroCandidate) {
                currentGesture = macroCandidate;
                if (heldMacroRef.current.kind !== macroCandidate) {
                  heldMacroRef.current = { kind: macroCandidate, since: now };
                } else if (
                  now - heldMacroRef.current.since > 620 &&
                  now - lastMacroTsRef.current > 1500
                ) {
                  lastMacroTsRef.current = now;
                  heldMacroRef.current = { kind: null, since: 0 };
                  if (macroCandidate === 'palm') {
                    callbacksRef.current?.onPalmGesture?.();
                  } else if (macroCandidate === 'victory') {
                    callbacksRef.current?.onCycleView?.();
                  } else if (macroCandidate === 'fist') {
                    callbacksRef.current?.onFistGesture?.();
                  }
                }
              } else {
                heldMacroRef.current = { kind: null, since: 0 };
              }

              // Handle two-finger scrolling when index + middle are held together
              if (isScrollPair) {
                currentGesture = 'scroll';
                if (lastScrollYRef.current !== null) {
                  const dy = (indexTip.y - lastScrollYRef.current) * window.innerHeight * 1.65;
                  if (Math.abs(dy) > 2) {
                    const container = findScrollableContainer(cx, cy);
                    if (container) {
                      container.scrollBy({ top: dy, behavior: 'auto' });
                    } else {
                      window.scrollBy({ top: dy, behavior: 'auto' });
                    }
                  }
                }
                lastScrollYRef.current = indexTip.y;
              } else {
                lastScrollYRef.current = null;
              }

              // Hit-test interactive element under the air cursor
              const hitTarget = getInteractiveTarget(cx, cy);
              if (hoveredElRef.current !== hitTarget) {
                if (hoveredElRef.current) {
                  hoveredElRef.current.removeAttribute('data-gesture-hover');
                }
                if (hitTarget) {
                  hitTarget.setAttribute('data-gesture-hover', 'true');
                }
                hoveredElRef.current = hitTarget;
              }

              // Detect Pinch-to-Select edge trigger
              if (isPinchingNow) {
                currentGesture = 'pinch';
                if (!pinchingRef.current && now - lastClickTsRef.current > 420) {
                  lastClickTsRef.current = now;
                  setPinchRipple({ id: Math.round(now), x: cx, y: cy });
                  if (hitTarget) {
                    triggerElementAction(hitTarget);
                  }
                }
              }
              pinchingRef.current = isPinchingNow;

              if (lastGestureUiRef.current !== currentGesture) {
                lastGestureUiRef.current = currentGesture;
                setGesture(currentGesture);
              }

              setCursor({
                x: cx,
                y: cy,
                visible: true,
                pinching: isPinchingNow,
                hoverLabel: getElementLabel(hitTarget),
              });
            }
          }

          rafRef.current = window.requestAnimationFrame(loop);
        };

        rafRef.current = window.requestAnimationFrame(loop);
      } catch (err: unknown) {
        if (cancelled) return;
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera access was denied. Allow camera permission to use hand gestures.'
            : 'Unable to start camera hand tracking.';
        setStatus('error');
        setError(msg);
        stopTracking();
      }
    };

    void init();

    return () => {
      cancelled = true;
      stopTracking();
    };
  }, [clearHoverTarget, enabled, stopTracking]);

  // Dispose HandLandmarker cleanly on full unmount
  useEffect(() => {
    return () => {
      try {
        landmarkerRef.current?.close();
      } catch {
        // ignore
      }
      landmarkerRef.current = null;
    };
  }, []);

  return {
    enabled,
    status,
    error,
    gesture,
    cursor,
    pinchRipple,
    videoRef,
    toggleEnabled,
    disable,
    setEnabled,
  };
}
