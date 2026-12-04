import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server, type DefaultEventsMap } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/index';
import { env } from './config/env';
import { getDatabaseRepository } from './db/index';
import { roomManager } from './rooms/roomManager';
import { authRouter } from './routes/authRoutes';
import { roleRouter } from './routes/roleRoutes';
import { userRouter } from './routes/userRoutes';
import { voiceRouter } from './routes/voiceRoutes';
import { registerSocketHandlers, type AppSocketData } from './socket/registerSocketHandlers';

const app = express();
app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
  }),
);
app.use(express.json());

// Health check & DB mode inspection
app.get('/api/health', (_req, res) => {
  const repo = getDatabaseRepository();
  res.json({
    ok: true,
    dbMode: repo.mode,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/rooms', (_req, res) => {
  res.json({
    ok: true,
    data: roomManager.listPublicRooms(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/users', userRouter);
app.use('/api/roles', roleRouter);
app.use('/api/voice', voiceRouter);

// Serve built React frontend in production (Render / unified single-origin deploy)
const clientDistPath = path.resolve(import.meta.dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api') ||
      req.path.startsWith('/socket.io')
    ) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
  console.log(`[Server] Serving static client from ${clientDistPath}`);
}

const httpServer = http.createServer(app);

export const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  AppSocketData
>(httpServer, {
  cors: {
    origin: env.clientOrigin,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

registerSocketHandlers(io);

// Khởi tạo DB repository khi boot để log rõ trạng thái kết nối
getDatabaseRepository();

httpServer.listen(env.port, () => {
  console.log(`[Server] Ma Soi Online server listening on http://localhost:${env.port}`);
});
