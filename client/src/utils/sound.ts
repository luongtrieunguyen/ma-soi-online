// Phát âm thanh hiệu ứng. File nằm trong client/public/sounds/ — muốn đổi tiếng
// chỉ cần thay file cùng tên (mp3).
export type SoundName = 'rooster' | 'crickets';

const SOUND_SRC: Record<SoundName, string> = {
  rooster: '/sounds/rooster.mp3',
  crickets: '/sounds/crickets.mp3',
};

const MUTE_KEY = 'masoi:sound-muted';
const cache = new Map<SoundName, HTMLAudioElement>();

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // localStorage có thể bị chặn (chế độ riêng tư) — bỏ qua
  }
}

export function playSound(name: SoundName, volume = 0.7): void {
  if (isSoundMuted()) return;
  try {
    let audio = cache.get(name);
    if (!audio) {
      audio = new Audio(SOUND_SRC[name]);
      cache.set(name, audio);
    }
    audio.currentTime = 0;
    audio.volume = volume;
    // Trình duyệt có thể chặn tự phát nếu người dùng chưa tương tác — không sao, bỏ qua
    void audio.play().catch(() => undefined);
  } catch {
    // ignore
  }
}
