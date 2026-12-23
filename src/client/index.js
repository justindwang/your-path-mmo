// Learn more about this file at:
// https://victorzhou.com/blog/build-an-io-game-part-1/#3-client-entrypoints
import { WATCHING } from './watching'; // first, so everything after it knows
import { watch, watchAnswer } from './watch';
import { connect, newPlayer, authenticate, link, playAsGuest } from './networking';
import { startRendering, stopRendering } from './renderer';
import { startCapturingInput, stopCapturingInput } from './input';
import { initState } from './state';
import './drops';

// I'm using a tiny subset of Bootstrap here for convenience - there's some wasted CSS,
// but not much. In general, you should be careful using Bootstrap because it makes it
// easy to unnecessarily bloat your site.
import './css/bootstrap-reboot.css';
import './css/main.css';
import './hand/hand'; // phones and controllers

const startButton = document.getElementById('start-button');
const input = document.getElementById('name-input');
const start = document.getElementById('start-text');
const name = document.getElementById('start-name-prompt');
const textbox = document.getElementById('name-input');
const select = document.getElementById('class-select');
const loginButton = document.getElementById('login-button');
let job = '';

// The server only knows who's playing by their connection. When that's lost, by a restart or a bad network, the character is
// saved and gone from the game, and the page would sit there doing nothing. So it loads again, which also gets the newest
// version, and signs in the way it did before (comeBack)
let playing = false;
let signedIn = null; // 'guest', 'link' (from PokeLabyrinth), 'discord', or nothing for a character that isn't saved
const COME_BACK = 'yourpath-back';
const note = document.getElementById('back-note');
function tell(words, onTap) {
  note.textContent = words;
  note.onclick = onTap || null;
  note.disabled = !onTap;
  note.hidden = false;
}
function comeBack() {
  if (signedIn === 'guest') {
    try {
      sessionStorage.setItem(COME_BACK, '1');
    } catch (error) {
      // then it's one more tap, on Continue as Guest
    }
  }
  // Discord's code only works once, so they get a new one. In a frame Discord can't open, and the page it's in signs them in
  if (signedIn === 'discord' && !framed) window.location.href = loginButton.href;
  else window.location.reload();
}
function wasComingBack() {
  try {
    const was = sessionStorage.getItem(COME_BACK) === '1';
    sessionStorage.removeItem(COME_BACK);
    return was;
  } catch (error) {
    return false;
  }
}
export function lostGame(reason) {
  if (WATCHING) return watchAnswer({ on: false });
  stopGame();
  if (!playing && !settingUp) return;
  // the server only ever ends a connection itself when the same character is opened somewhere else. Coming back by itself
  // would throw that one out, and the two would go on forever
  if (reason === 'io server disconnect') tell('This character is open in another window. Tap to play here', comeBack);
  else tell('Lost the connection. Trying to reconnect...');
}
export function foundAgain() {
  if (WATCHING) return watchAnswer({ over: true });
  if (!playing && !settingUp) return;
  if (signedIn === 'guest' || signedIn === 'link') comeBack();
  else tell(signedIn === 'discord' ? 'The game restarted. Tap to log back in' : 'The game restarted. Tap to start again', comeBack);
}

// A guest's character is saved under a key only this browser has (src/server/link.js). Null where the browser won't keep one
const GUEST_KEY = 'yourpath-guest';
function guestToken(make) {
  try {
    if (make && !localStorage.getItem(GUEST_KEY)) {
      localStorage.setItem(GUEST_KEY, Array.from(window.crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(''));
    }
    return localStorage.getItem(GUEST_KEY);
  } catch (error) {
    return null;
  }
}
const guestWords = () => (guestToken() ? 'Continue as Guest' : 'Play as Guest');
start.textContent = guestWords();

// Logging in with Discord while the game is inside another page (the Low-Key Cafe in PokeLabyrinth).
// Discord won't open inside a frame, so it gets a window of its own. That window comes back here with
// a code, hands it to the game that opened it, and closes.
const HOMES = ['https://www.yourpathmmo.com', 'https://yourpathmmo.com', window.location.origin];
const framed = window.self !== window.top;
const arrived = new URLSearchParams(window.location.search);
const handedOver = !framed && window.opener && arrived.get('code') && (arrived.get('state') || '').startsWith('frame-');
if (handedOver) {
  // only a page of ours ever gets the code, whoever opened this window
  HOMES.forEach((home) => {
    try {
      window.opener.postMessage({ type: 'yourpath-login', code: arrived.get('code'), state: arrived.get('state') }, home);
    } catch (error) {
      // not that one
    }
  });
  window.close();
}
if (framed) {
  let waitingFor = null;
  loginButton.addEventListener('click', (event) => {
    event.preventDefault();
    waitingFor = 'frame-' + Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    window.open(loginButton.href + '&state=' + waitingFor, 'yourpath-login', 'popup,width=520,height=780');
  });
  window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (!waitingFor || !HOMES.includes(event.origin) || data.type !== 'yourpath-login' || data.state !== waitingFor || !data.code) return;
    waitingFor = null; // one login for each press of the button
    signedIn = 'discord';
    authenticate(data.code, guestToken());
  });
}

// Playing at a cafe computer in PokeLabyrinth: once this page is ready it says so, and the page it's in sends a pass for their
// account there (src/server/link.js). It's only good on our server, once, so what it says is checked there and not here.
// Anyone who has already started as a guest is left alone.
let linking = null;
let settingUp = false;
let asked = false; // to play as a guest
function askForLink() {
  window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (event.source !== window.parent || data.type !== 'yourpath-link' || typeof data.pass !== 'string' || linking || settingUp || asked) return;
    start.textContent = 'Signing in...';
    loginButton.style.display = 'none';
    linking = setTimeout(linkOver, 6000);
    link(data.pass, guestToken());
  });
  window.parent.postMessage({ type: 'yourpath-ready' }, '*');
}
// no answer, or not a good one: the start screen as it always was
function linkOver() {
  clearTimeout(linking);
  linking = null;
  start.textContent = guestWords();
  if (!settingUp) loginButton.style.display = '';
}

// Enter opens the chat of the page the game is in. Nothing here uses it but the name box
if (framed) document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.repeat && !event.target.matches('input, textarea')) window.parent.postMessage({ type: 'yourpath-enter' }, '*');
});

// tells the page the game is in that somebody's playing now, so it can show its how to play
function announcePlaying() {
  playing = true;
  if (framed) window.parent.postMessage({ type: 'yourpath-playing' }, '*');
}

if (WATCHING) watch(); // looking on from PokeLabyrinth: nobody signs in, and nothing's played
else connect(stopGame).then(() => {

  const fragment = new URLSearchParams(window.location.search);
  const code = fragment.get('code');
  if(handedOver) return; // the game that opened this window has it
  if(code) {
    console.log('code sending');
    signedIn = 'discord';
    authenticate(code, guestToken());
  }
  else{
    // guest play
    startButton.onclick = () => {
      if (linking || settingUp || asked) return;
      const token = guestToken(true);
      if (!token) return characterSetup();
      asked = true;
      signedIn = 'guest';
      playAsGuest(token); // manageLogin takes it from there: their character, or making one
    };
    if (wasComingBack()) startButton.onclick();
    else if (framed) askForLink();
  }
}).catch(console.error);

function characterSetup(){
  settingUp = true;
  // Start!
  document.getElementById('start-arrow').style.display = 'none';
  loginButton.style.display = 'none';
  input.style.visibility = 'visible';
  input.style.opacity = 1;
  start.style.visibility = 'hidden';
  start.style.opacity = 0;
  name.style.visibility = 'visible';
  name.style.opacity = 1;
  input.addEventListener("keyup", ({key}) => {
      if (key === "Enter") {
          // remove start button listener
          var old_element = document.getElementById("start-button");
          var new_element = old_element.cloneNode(true);
          old_element.parentNode.replaceChild(new_element, old_element);

          const startClass = document.getElementById('start-class-prompt');
          const name2 = document.getElementById('start-name-prompt');

          startClass.style.visibility = 'visible';
          startClass.style.opacity = 1;
          name2.style.visibility = 'hidden';
          name2.style.opacity = 0;
          textbox.style.visibility = 'hidden';
          textbox.style.opacity = 0;
          select.style.visibility = 'visible';
          select.style.opacity = 1;
          document.getElementById('class-knight').addEventListener('click', () => {job = 'knight'; startGame();});
          document.getElementById('class-knightess').addEventListener('click', () => {job = 'knightess'; startGame();});
          document.getElementById('class-warrior').addEventListener('click', () => {job = 'warrior'; startGame();});
          document.getElementById('class-warrioress').addEventListener('click', () => {job = 'warrioress'; startGame();});
          document.getElementById('class-mage').addEventListener('click', () => {job = 'mage'; startGame();});
          document.getElementById('class-sorceress').addEventListener('click', () => {job = 'sorceress'; startGame();});
          document.getElementById('class-ranger').addEventListener('click', () => {job = 'ranger'; startGame();});
          document.getElementById('class-archeress').addEventListener('click', () => {job = 'archeress'; startGame();});
          document.getElementById('class-ninja').addEventListener('click', () => {job = 'ninja'; startGame();});
          document.getElementById('class-kunoichi').addEventListener('click', () => {job = 'kunoichi'; startGame();});
      }
  });
}

export function stopGame() {
  stopCapturingInput();
  stopRendering();
}

function startGame() {
  let player = {
    name: input.value,
    job: job,
  }
  newPlayer(player);
  announcePlaying();
  initState();
  startCapturingInput();
  startRendering();

}

export function manageLogin(obj){
  if(obj.message == 'linkFailed')
    return linkOver();
  if(linking){
    clearTimeout(linking);
    linking = null;
    signedIn = 'link';
    window.parent.postMessage({ type: 'yourpath-linked' }, '*');
  }
  if(obj.message == 'newPlayer'){
    characterSetup();
  }
  else{
    // returning player
    announcePlaying();
    initState();
    startCapturingInput();
    startRendering();

  }
}