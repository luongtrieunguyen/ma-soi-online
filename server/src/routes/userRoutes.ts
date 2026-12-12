import { Router } from 'express';
import { getDatabaseRepository } from '../db/index';
import { attachAdminFlag } from './authRoutes';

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
    res.json({ ok: true, data: attachAdminFlag(profile) });
  } catch (err) {
    console.error('[Users] /:userId/profile error:', err);
    res.status(500).json({ ok: false, error: 'Lỗi tải thông tin hồ sơ.' });
  }
});

userRouter.patch('/:userId/profile', async (req, res) => {
  try {
    const { userId } = req.params;
    const body = req.body as { avatarKey?: unknown };
    const avatarKey = typeof body.avatarKey === 'string' ? body.avatarKey.trim() : '';

    if (!/^avatar-[1-8]$/.test(avatarKey)) {
      res.status(400).json({
        ok: false,
        error: 'Mã avatar không hợp lệ.',
      });
      return;
    }

    const repo = getDatabaseRepository();
    const updated = await repo.updateUserAvatar(userId, avatarKey);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Không tìm thấy người chơi.' });
      return;
    }
    res.json({ ok: true, data: attachAdminFlag(updated) });
  } catch (err) {
    console.error('[Users] PATCH /:userId/profile error:', err);
    res.status(500).json({ ok: false, error: 'Không thể cập nhật hồ sơ.' });
  }
});
