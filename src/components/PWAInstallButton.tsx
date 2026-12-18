import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'compact' | 'menu';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'primary' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    const className =
      variant === 'compact'
        ? 'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-[#22b8cf] text-[#08131d] font-semibold text-xs hover:bg-[#3ccce2] transition-colors cursor-pointer whitespace-nowrap shadow-lg'
        : variant === 'menu'
        ? 'w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#163147] border border-[#3ccce2]/50 text-sm font-semibold text-[#7ae7f7] hover:bg-[#1e405c] cursor-pointer'
        : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 rounded-lg bg-[#19283a]/95 border border-[#3ccce2]/55 text-[#7ae7f7] font-semibold text-sm hover:bg-[#22354d] transition-colors cursor-pointer shadow-lg';

    return (
      <button type="button" onClick={install} className={className}>
        <Download className="w-4 h-4 shrink-0" />
        <span>{variant === 'compact' ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    const className =
      variant === 'compact'
        ? 'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-[#142030]/95 border border-[#3ccce2]/45 text-xs font-medium text-[#7ae7f7] hover:bg-[#1d2d42] cursor-pointer whitespace-nowrap'
        : variant === 'menu'
        ? 'w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#163147] border border-[#3ccce2]/45 text-sm font-medium text-[#7ae7f7] hover:bg-[#1e405c] cursor-pointer'
        : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#142030]/95 border border-[#3ccce2]/45 text-sm font-medium text-[#7ae7f7] hover:bg-[#1d2d42] cursor-pointer';

    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={className}>
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{variant === 'compact' ? 'Add App' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080c12]/85 p-4">
            <div className="w-full max-w-sm rounded-xl bg-[#111722] border border-[#e2b96f]/35 p-6 shadow-2xl">
              <h3 className="font-display text-lg font-bold text-[#f3efe6]">Install on iPhone / iPad</h3>
              <p className="mt-2 text-sm text-[#c5cedb] leading-relaxed">
                1. Tap the <strong className="text-[#f3efe6]">Share</strong> button in the Safari toolbar.
                <br />
                2. Scroll down and tap <strong className="text-[#f3efe6]">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-lg bg-[#e2b96f] py-2 text-sm font-semibold text-[#101620] hover:bg-[#f0ca82] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
