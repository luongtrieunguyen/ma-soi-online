import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isSoundMuted, setSoundMuted } from '../../utils/sound';

export function SoundToggle() {
  const [muted, setMuted] = useState(() => isSoundMuted());

  return (
    <button
      type="button"
      onClick={() => {
        setSoundMuted(!muted);
        setMuted(!muted);
      }}
      title={muted ? 'Bật âm thanh hiệu ứng' : 'Tắt âm thanh hiệu ứng'}
      className="fixed bottom-4 left-4 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-slate-200 shadow-lg backdrop-blur transition hover:bg-slate-800"
    >
      {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
    </button>
  );
}
