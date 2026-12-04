import { Router } from 'express';
import type { LoginRequest } from '../../../shared/index';
import { getDatabaseRepository } from '../db/index';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  try {
    const body = req.body as Partial<LoginRequest>;
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';

    if (displayName.length < 2 || displayName.length > 24) {
      res.status(400).json({
        ok: false,
        error: 'Tên hiển thị phải có độ dài từ 2 đến 24 ký tự.',
      });
      return;
    }

    const existingUserId =
      typeof body.existingUserId === 'string' && body.existingUserId.trim().length > 0
        ? body.existingUserId.trim()
        : undefined;

    const repo = getDatabaseRepository();
    const result = await repo.loginOrCreateUser(displayName, existingUserId);

    res.json({
      ok: true,
      data: result,
    });
  } catch (err) {
    console.error('[Auth] /login error:', err);
    res.status(500).json({
      ok: false,
      error: 'Không thể đăng nhập hoặc tạo tài khoản. Vui lòng thử lại.',
    });
  }
});
