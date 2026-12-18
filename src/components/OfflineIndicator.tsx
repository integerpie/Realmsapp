import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-[calc(4.5rem+env(safe-area-inset-top))] right-4 z-40 flex items-center gap-2 rounded-lg bg-[#b45309] border border-[#fbbf24]/50 px-3 py-1.5 text-xs font-medium text-[#fffbeb] shadow-lg pointer-events-none">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Playing locally</span>
    </div>
  );
};
