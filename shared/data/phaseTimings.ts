/**
 * Thời lượng hiệu ứng chuyển pha (ms). Dùng chung cho server + client:
 * - Server CỘNG thêm khoảng này vào bộ đếm của pha, để hiệu ứng không ăn vào
 *   thời gian thảo luận / bỏ phiếu / hành động đêm.
 * - Client dùng để canh độ dài animation cho khớp.
 */
export const PHASE_ANIMATION_MS = {
  /** Phát bài + lật bài, cộng vào pha ROLE_REVEAL */
  roleDeal: 4500,
  /** Trời tối + cú nhắm mắt, cộng vào pha đêm đầu tiên của mỗi đêm */
  nightIntro: 3500,
  /** Toàn bộ pha MORNING_REVEAL: trời sáng (~3s) + thông báo người chết */
  morningReveal: 7000,
  /** Banner "Bắt đầu thảo luận" / "Bắt đầu bỏ phiếu" */
  dayAnnounce: 2500,
  /** Khóa lựa chọn cuối pha chọn để hiện hiệu ứng hành động trước khi chuyển pha */
  actionResolve: 3000,
} as const;

/** Thời gian xem bài gốc của pha ROLE_REVEAL (trước khi cộng hiệu ứng) */
export const ROLE_REVEAL_BASE_MS = 8000;
