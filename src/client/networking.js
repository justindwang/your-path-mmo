// Learn more about this file at:
// https://victorzhou.com/blog/build-an-io-game-part-1/#4-client-networking
import io from 'socket.io-client';
import { processGameUpdate } from './state';
import { manageLogin, lostGame, foundAgain } from './index';
import { log } from './input';
import { smithAnswer } from './smith';
import { travelAnswer } from './travel';
import { watchAnswer } from './watch';
const Constants = require('../shared/constants');

const socketProtocol = (window.location.protocol.includes('https')) ? 'wss' : 'ws';
const socket = io(`${socketProtocol}://${window.location.host}`, { reconnection: true });
const connectedPromise = new Promise(resolve => {
  socket.on('connect', () => {
    console.log('Connected to server!');
    resolve();
  });
});

export const connect = onGameOver => (
  connectedPromise.then(() => {
    // Register callbacks
    socket.on(Constants.MSG_TYPES.GAME_UPDATE, processGameUpdate);
    socket.on(Constants.MSG_TYPES.AUTHENTICATED, manageLogin);
    socket.on(Constants.MSG_TYPES.LOG_MESSAGE, log);
    socket.on(Constants.MSG_TYPES.SMITH, smithAnswer);
    socket.on(Constants.MSG_TYPES.TRAVEL, travelAnswer);
    socket.on(Constants.MSG_TYPES.WATCH, watchAnswer);
    socket.on('disconnect', (reason) => {
      console.log('Disconnected from server.');
      lostGame(reason);
    });
    socket.on('connect', foundAgain); // not the first time, which was before this
  })
);

export const newPlayer = player => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.NEW_PLAYER, player);
  else 
    console.log('Not connected to server.');
};

export const keyInput = key => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.INPUT, key);
  else 
    console.log('Not connected to server.');
};

export const mouseMapInput = coords => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.MOUSE_MAP_INPUT, coords);
  else 
    console.log('Not connected to server.');
};

export const menuInput = input => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.MENU_INPUT, input);
  else 
    console.log('Not connected to server.');
};

export const authenticate = (code, guest) => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.AUTHENTICATE, code, guest);
  else 
    console.log('Not connected to server.');
};

export const link = (pass, guest) => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.LINK, pass, guest);
};

export const look = pass => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.WATCH, pass);
};

export const playAsGuest = guest => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.GUEST, guest);
};

export const skillInput = coords => {
  if (socket.connected)
    socket.emit(Constants.MSG_TYPES.SKILL_INPUT, coords);
  else 
    console.log('Not connected to server.');
}
