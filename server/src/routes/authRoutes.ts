import { Router } from 'express';
import {
  validatePasswordInput,
  validateUsernameInput,
  type AuthCredentialsRequest,
} from '../../../shared/index';
import { getDatabaseRepository } from '../db/index';

export const authRouter = Router();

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
      data: { user: result.user },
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
      data: { user: result.user },
    });
  } catch (err) {
    console.error('[Auth] /login error:', err);
    res.status(500).json({
      ok: false,
      error: 'Không thể đăng nhập. Vui lòng thử lại.',
    });
  }
});
