import { Router } from 'express';
import { getDatabaseRepository } from '../db/index';

export const userRouter = Router();

userRouter.get('/leaderboard', async (req, res) => {
  try {
    const limitRaw = Number(req.query.limit ?? 20);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;
    const repo = getDatabaseRepository();
    const users = await repo.getLeaderboard(limit);
    res.json({ ok: true, data: users });
  } catch (err) {
    console.error('[Users] /leaderboard error:', err);
    res.status(500).json({ ok: false, error: 'Lỗi tải bảng xếp hạng.' });
  }
});

userRouter.get('/:userId/profile', async (req, res) => {
  try {
    const { userId } = req.params;
    const repo = getDatabaseRepository();
    const profile = await repo.getUserProfileWithHistory(userId, 15);
    if (!profile) {
      res.status(404).json({ ok: false, error: 'Không tìm thấy người chơi.' });
      return;
    }
    res.json({ ok: true, data: profile });
  } catch (err) {
    console.error('[Users] /:userId/profile error:', err);
    res.status(500).json({ ok: false, error: 'Lỗi tải thông tin hồ sơ.' });
  }
});

userRouter.patch('/:userId/profile', async (req, res) => {
  try {
    const { userId } = req.params;
    const body = req.body as { displayName?: unknown; avatarKey?: unknown };
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';

    if (displayName.length < 2 || displayName.length > 24) {
      res.status(400).json({
        ok: false,
        error: 'Tên hiển thị phải từ 2 đến 24 ký tự.',
      });
      return;
    }

    const avatarKey = typeof body.avatarKey === 'string' ? body.avatarKey.trim() : undefined;
    const repo = getDatabaseRepository();
    const updated = await repo.updateUserDisplayName(userId, displayName, avatarKey);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Không tìm thấy người chơi.' });
      return;
    }
    res.json({ ok: true, data: updated });
  } catch (err) {
    console.error('[Users] PATCH /:userId/profile error:', err);
    res.status(500).json({ ok: false, error: 'Không thể cập nhật hồ sơ.' });
  }
});
