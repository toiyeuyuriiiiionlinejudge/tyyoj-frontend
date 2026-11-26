import { useEffect, useRef } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      refetchIntervalInBackground: false,
      retry: 1,
      staleTime: 3000,
    },
  },
});

let sharedSocket: Socket | null = null;
let sharedSocketToken: string | null = null;

export function getRealtimeSocket(token?: string | null): Socket {
  const normalizedToken = token || null;
  if (!sharedSocket) {
    sharedSocketToken = normalizedToken;
    sharedSocket = io(window.location.origin, {
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
      auth: normalizedToken ? { token: normalizedToken } : {},
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });
  } else if (sharedSocketToken !== normalizedToken) {
    sharedSocketToken = normalizedToken;
    sharedSocket.auth = normalizedToken ? { token: normalizedToken } : {};
    if (sharedSocket.connected) {
      sharedSocket.disconnect().connect();
    } else {
      sharedSocket.connect();
    }
  }
  return sharedSocket;
}

export function useSocketRoom(
  room: string | null,
  token?: string | null,
  handlers?: Record<string, (payload: any) => void>,
  invalidateKeys?: ReadonlyArray<ReadonlyArray<unknown>>
) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const invalidateRef = useRef(invalidateKeys);
  invalidateRef.current = invalidateKeys;

  useEffect(() => {
    if (!room) return;
    const socket = getRealtimeSocket(token);
    let hasConnectedOnce = socket.connected;

    const join = () => {
      if (token) {
        socket.emit('join_room', { room, token });
      } else {
        socket.emit('join_room', room);
      }
    };

    const onConnect = () => {
      join();
      if (hasConnectedOnce && invalidateRef.current) {
        for (const key of invalidateRef.current) {
          queryClient.invalidateQueries({ queryKey: [...key] });
        }
      }
      hasConnectedOnce = true;
    };

    if (socket.connected) {
      join();
    }
    socket.on('connect', onConnect);

    const eventEntries = Object.keys(handlersRef.current || {});
    const boundListeners: Array<[string, (payload: any) => void]> = [];
    for (const eventName of eventEntries) {
      const listener = (payload: any) => {
        handlersRef.current?.[eventName]?.(payload);
      };
      socket.on(eventName, listener);
      boundListeners.push([eventName, listener]);
    }

    return () => {
      socket.off('connect', onConnect);
      for (const [eventName, listener] of boundListeners) {
        socket.off(eventName, listener);
      }
      if (socket.connected) {
        socket.emit('leave_room', room);
      }
    };
  }, [room, token]);
}
