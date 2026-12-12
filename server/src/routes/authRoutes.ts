import { Router } from 'express';
import {
  validatePasswordInput,
  validateUsernameInput,
  type AuthCredentialsRequest,
  type UserProfile,
} from '../../../shared/index';
import { env } from '../config/env';
import { getDatabaseRepository } from '../db/index';
import { createSessionToken, verifySessionToken } from '../db/sessionToken';
import { roomManager } from '../rooms/roomManager';

export const authRouter = Router();

export function attachAdminFlag<T extends UserProfile>(user: T): T {
  return env.isAdminUsername(user.id) ? { ...user, isAdmin: true } : user;
}

function parseCredentials(body: Partial<AuthCredentialsRequest>) {
  const username = typeof body.username === 'string' ? body.username : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const usernameError = validateUsernameInput(username);
  if (usernameError) return { ok: false as const, error: usernameError };

  const passwordError = validatePasswordInput(password);
  if (passwordError) return { ok: false as const, error: passwordError };

  return { ok: true as const, username, password };
}

authRouter.post('/register', async (req, res) => {
  try {
    const parsed = parseCredentials(req.body as Partial<AuthCredentialsRequest>);
    if (!parsed.ok) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }

    const repo = getDatabaseRepository();
    const result = await repo.registerUser(parsed.username, parsed.password);
    if (!result.ok) {
      res.status(409).json({ ok: false, error: result.error });
      return;
    }

    res.status(201).json({
      ok: true,
      data: {
        user: attachAdminFlag(result.user),
        sessionToken: createSessionToken(result.user.id),
      },
    });
  } catch (err) {
    console.error('[Auth] /register error:', err);
    res.status(500).json({
      ok: false,
      error: 'Không thể đăng ký tài khoản. Vui lòng thử lại.',
    });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const parsed = parseCredentials(req.body as Partial<AuthCredentialsRequest>);
    if (!parsed.ok) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }

    const repo = getDatabaseRepository();
    const result = await repo.loginUser(parsed.username, parsed.password);
    if (!result.ok) {
      res.status(401).json({ ok: false, error: result.error });
      return;
    }

    res.json({
      ok: true,
      data: {
        user: attachAdminFlag(result.user),
        sessionToken: createSessionToken(result.user.id),
      },
    });
  } catch (err) {
    console.error('[Auth] /login error:', err);
    res.status(500).json({
      ok: false,
      error: 'Không thể đăng nhập. Vui lòng thử lại.',
    });
  }
});

authRouter.get('/session', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';

    const username = token ? verifySessionToken(token) : null;
    if (!username) {
      res.status(401).json({ ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
      return;
    }

    const repo = getDatabaseRepository();
    const user = await repo.getUserById(username);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Tài khoản không còn tồn tại.' });
      return;
    }

    const candidateRoomId = roomManager.getUserRoomId(user.id) ?? null;
    const activeRoomId =
      candidateRoomId && roomManager.getRoom(candidateRoomId) ? candidateRoomId : null;

    res.json({
      ok: true,
      data: {
        user: attachAdminFlag(user),
        activeRoomId,
      },
    });
  } catch (err) {
    console.error('[Auth] /session error:', err);
    res.status(500).json({ ok: false, error: 'Không thể khôi phục phiên đăng nhập.' });
  }
});
