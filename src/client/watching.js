// Is this page somebody looking on (watch.js), and not playing? Loaded before anything else, so the rest knows as it starts
export const WATCHING = window.self !== window.top && new URLSearchParams(window.location.search).has('watch');
if (WATCHING) document.body.classList.add('watch');
