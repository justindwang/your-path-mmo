const Game = require('../src/server/game');

test('nothing hurts somebody new who is still reading, until they do something', () => {
  jest.useFakeTimers();
  const game = new Game();
  const socket = { id: 'new', emit() {} };
  const start = () => {
    const p = game.players.new;
    p.reading = true;
    p.hp = p.hpMax;
    return p;
  };
  game.addPlayer(socket, 'New', 'knight');
  [
    () => game.handleInput(socket, 'up'),
    () => game.handleMouseMapInput(socket, { x: 10, y: 10 }),
    () => game.handleSkillInput(socket, { x: 5, y: 5 }),
  ].forEach((act) => {
    const p = start();
    p.takeDamage(5);
    expect(p.hp).toBe(p.hpMax);
    act();
    p.takeDamage(5);
    expect(p.hp).toBe(p.hpMax - 5);
  });
});
