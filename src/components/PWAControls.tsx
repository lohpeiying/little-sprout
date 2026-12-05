import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstallNatively, isIOS, isInstalled, installApp } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!canInstallNatively && !isIOS) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canInstallNatively) {
            void installApp();
          } else {
            setShowIOSGuide(true);
          }
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] text-xs font-semibold text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#3D7A5A]" />
        Install App
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#2B241D]/50 flex items-center justify-center p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="bg-white border border-[#E8DFD1] rounded-2xl p-5 max-w-sm w-full shadow-lg space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#2B241D]">
                Install Little Sprout on iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-[#6E6155] hover:bg-[#F7F1E5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-xs text-[#5C5045] space-y-2 list-decimal pl-4">
              <li className="flex items-center gap-1.5">
                Tap the <Share className="w-3.5 h-3.5 text-[#3D7A5A] inline" /> <strong>Share</strong> icon in Safari’s toolbar.
              </li>
              <li>
                Scroll down and choose <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> for full-screen offline bilingual learning.
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#2B241D] text-white text-xs font-semibold shadow-lg border border-[#473B30]"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F3D7A8]" />
      Offline Mode · Core games & saved keepsakes work offline
    </div>
  );
};
