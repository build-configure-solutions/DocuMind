import { io } from 'socket.io-client';

let API_BASE = import.meta.env.VITE_API_BASE_URL || '';

if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
  API_BASE = '';
}

// Create socket instance with auth token from localStorage
export const socket = io(API_BASE || window.location.origin, {
  autoConnect: false,
  withCredentials: true,
  auth: (cb) => {
    // Lazy getter: reads token at connection time (handles login after init)
    cb({ token: localStorage.getItem('documind_token') });
  },
});

export const connectSocket = () => {
  if (!socket.connected) {
    socket.connect();
  }
};

export const disconnectSocket = () => {
  if (socket.connected) {
    socket.disconnect();
  }
};
