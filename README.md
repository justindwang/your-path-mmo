Your Path MMO
=====================

An opensource mmo dungeon crawler browser game written in js using [js-roguelike-skeleton](https://github.com/unstoppablecarl/js-roguelike-skeleton)

Play the latest single player version [here](https://justindwang.github.io/your-path/)

Built with [Node.js](https://nodejs.org/), [socket.io](https://socket.io/), and [HTML5 Canvas](https://www.w3schools.com/html/html5_canvas.asp).

## Development

To get started, make sure you have Node and NPM installed. Then,

```bash
$ npm install
$ npm run develop
```

on your local machine.

To run the project in a production setting, simply

```bash
$ npm install
$ npm run build
$ npm start
```

Discord login needs the app's client secret in the environment as `DISCORD_CLIENT_SECRET`, or in a file called `.env` in this
folder with the line `DISCORD_CLIENT_SECRET=...`. Never commit it.

## Tests

To run the tests for this this project, simply

```bash
$ npm install
$ npm test
```
