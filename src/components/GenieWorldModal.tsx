import React, { useEffect, useRef, useState } from 'react';
import { Compass, Play, Square, X, AlertCircle, Sparkles } from 'lucide-react';
import { GenieMoveKey, GenieWorldHandle, startGenieWorld } from '../world/genieClient';

interface GenieWorldModalProps {
  open: boolean;
  defaultPrompt: string;
  onClose: () => void;
}

const KEY_MAP: Record<string, GenieMoveKey> = {
  KeyW: 'key_w',
  KeyA: 'key_a',
  KeyS: 'key_s',
  KeyD: 'key_d',
  ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down',
  ArrowLeft: 'arrow_left',
  ArrowRight: 'arrow_right',
};

export const GenieWorldModal: React.FC<GenieWorldModalProps> = ({ open, defaultPrompt, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handleRef = useRef<GenieWorldHandle | null>(null);
  const activeKeysRef = useRef<Set<GenieMoveKey>>(new Set());

  const [prompt, setPrompt] = useState(defaultPrompt);
  const [steerInput, setSteerInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'ended' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(120);

  useEffect(() => {
    setPrompt(defaultPrompt);
  }, [defaultPrompt]);

  const stopSession = async () => {
    const current = handleRef.current;
    handleRef.current = null;
    if (current) {
      await current.stop();
    }
    setStatus((prev) => (prev === 'live' || prev === 'connecting' ? 'ended' : prev));
  };

  useEffect(() => {
    if (!open) {
      void stopSession();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      void stopSession();
    };
  }, []);

  useEffect(() => {
    if (status !== 'live') return;
    setSecondsLeft(120);
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  useEffect(() => {
    if (!open || status !== 'live') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.repeat) return;
      const mapped = KEY_MAP[e.code];
      if (mapped && handleRef.current) {
        e.preventDefault();
        activeKeysRef.current.add(mapped);
        void handleRef.current.sendKey('key_down', mapped);
      } else if (e.code === 'KeyE' && handleRef.current) {
        void handleRef.current.steerWorld('A flock of golden birds rises from the castle battlements');
      } else if (e.code === 'Space' && handleRef.current) {
        e.preventDefault();
        void handleRef.current.steerWorld('Wind sweeps across the tall grass and harbor banners');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = KEY_MAP[e.code];
      if (mapped && handleRef.current && activeKeysRef.current.has(mapped)) {
        activeKeysRef.current.delete(mapped);
        void handleRef.current.sendKey('key_up', mapped);
      }
    };

    const onBlur = () => {
      if (!handleRef.current) return;
      for (const k of activeKeysRef.current) {
        void handleRef.current.sendKey('key_up', k);
      }
      activeKeysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      onBlur();
    };
  }, [open, status]);

  const handleLaunch = async () => {
    if (!videoRef.current) return;
    setErrorMsg(null);
    setStatus('connecting');

    try {
      const resp = await fetch('/api/genie/session', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok || !data.interactionId || !data.authToken) {
        throw new Error(data.error || `Server returned ${resp.status}`);
      }

      const handle = await startGenieWorld(
        videoRef.current,
        data.interactionId,
        data.authToken,
        prompt,
        (errMessage) => {
          setErrorMsg(errMessage);
          setStatus('error');
        },
        () => {
          setStatus('ended');
          handleRef.current = null;
        },
      );
      handleRef.current = handle;
      setStatus('live');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  };

  const handleSteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handleRef.current || !steerInput.trim()) return;
    const text = steerInput.trim();
    setSteerInput('');
    await handleRef.current.steerWorld(text);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080b10]/90 p-4">
      <div className="w-full max-w-4xl rounded-xl bg-[#111722] border border-[#e2b96f]/30 shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Compass className="w-4 h-4 text-[#e2b96f]" />
            <h2 className="font-display text-base font-semibold tracking-wide text-[#f3efe6]">
              Genie 4 Live World Stream
            </h2>
            <span className="text-xs text-[#9aa5b4]">
              720p WebRTC · {status === 'live' ? `${secondsLeft}s remaining` : '120s session cap'}
            </span>
          </div>
          <button
            type="button"
            onClick={async () => {
              await stopSession();
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#9aa5b4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close Genie 4 view"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-[#070a0f] flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />

          {status !== 'live' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0b1018]/92">
              {status === 'connecting' ? (
                <p className="text-sm text-[#e2b96f]">Establishing WebRTC world stream...</p>
              ) : (
                <>
                  <p className="max-w-lg text-sm text-[#c7d0dc] mb-4">
                    Step inside your selected realm in a real-time interactive Genie 4 video world. Requires a paid Gemini API key configured in Secrets.
                  </p>
                  {errorMsg && (
                    <div className="mb-4 max-w-lg flex items-start gap-2 rounded-lg bg-red-950/70 border border-red-500/40 px-3.5 py-2.5 text-left text-xs text-red-200">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <div className="w-full max-w-xl mb-4">
                    <textarea
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      rows={3}
                      className="w-full rounded-lg bg-[#0d121a] border border-white/15 px-3 py-2 text-xs text-[#f3efe6] focus:outline-none focus:border-[#e2b96f]"
                      placeholder="Describe the first-person POV scene..."
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleLaunch}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#e2b96f] text-[#111722] font-semibold text-sm hover:bg-[#ecc987] transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Start Live World
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 bg-[#0e141d]">
          <form onSubmit={handleSteerSubmit} className="flex-1 min-w-[240px] flex items-center gap-2">
            <input
              type="text"
              value={steerInput}
              onChange={(e) => setSteerInput(e.target.value)}
              disabled={status !== 'live'}
              placeholder="Steer the world (e.g., 'storm clouds gather over the harbor')"
              className="flex-1 rounded-lg bg-[#161e2b] border border-white/10 px-3 py-1.5 text-xs text-[#f3efe6] placeholder:text-[#768396] focus:outline-none focus:border-[#e2b96f] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={status !== 'live' || !steerInput.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium text-[#f3efe6] hover:bg-white/15 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#e2b96f]" />
              Steer
            </button>
          </form>

          <div className="flex items-center gap-3 text-xs text-[#9aa5b4]">
            <span>WASD / Arrows Move</span>
            <span>·</span>
            <span>E / Space World Event</span>
            {status === 'live' && (
              <button
                type="button"
                onClick={stopSession}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/90 text-white font-medium hover:bg-red-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3 h-3" />
                Stop Session
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
