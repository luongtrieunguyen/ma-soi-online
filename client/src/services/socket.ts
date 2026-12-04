import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/index';

export type AppClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: AppClientSocket | null = null;

export function getAppSocket(): AppClientSocket {
  if (!socketInstance) {
    socketInstance = io({
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}

export function connectAppSocket(): AppClientSocket {
  const socket = getAppSocket();
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectAppSocket(): void {
  if (socketInstance?.connected) {
    socketInstance.disconnect();
  }
}
