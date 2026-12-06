'use strict';

const fs = require('fs');

const {Battle} = require('@pkmn/client');
const {Generations} = require('@pkmn/data');
const {Protocol} = require('@pkmn/protocol');
const {Dex} = require('@pkmn/sim');
const {LogFormatter} = require('@pkmn/view');

const {ExhaustiveRunner, Runner, UNLOGGED} = require('./client');

const SKIPPED = new Set([]);

describe('client', () => {
  it('test', async () => {
    const opts = {prng: [1, 2, 3, 4]};
    for (const format of ExhaustiveRunner.FORMATS) {
      opts.format = format;
      expect(await (new ExhaustiveRunner(opts).run())).toBe(0);
    }
  });

  it('fixtures', () => {
    for (const name of fs.readdirSync(`${__dirname}/fixtures/input`)) {
      if (SKIPPED.has(name)) continue;

      const input = fs.readFileSync(`${__dirname}/fixtures/input/${name}`, 'utf8');
      const expected = fs.readFileSync(`${__dirname}/fixtures/output/${name}`, 'utf8');
      const perspective = name.endsWith('p1.log') ? 'p1' : 'p2';

      const gens = new Generations(Dex);
      const battle = new Battle(gens);
      const formatter = new LogFormatter(perspective, battle);

      let actual = '';
      for (const line of input.split('\n')) {
        const {args, kwArgs} = Protocol.parseBattleLine(line);
        if (!UNLOGGED.has(args[0])) actual += formatter.formatText(args, kwArgs);
        battle.add(args, kwArgs);
      }
      try {
        expect(actual).toEqual(expected);
      } catch (e) {
        console.error(name);
        throw e;
      }
    }
  });

  it('steps synchronously even when steps exceed 300ms', async () => {
    const realNow = Date.now;
    let now = realNow();
    Date.now = () => (now += 301);
    try {
      const stream = [
        [
          '|t:|1',
          '|gametype|singles',
          '|player|p1|Bot 1||',
          '|player|p2|Bot 2||',
          '|teamsize|p1|1',
          '|teamsize|p2|1',
          '|gen|7',
          '|tier|[Gen 7] Custom Game',
          '|start',
          '|switch|p1a: Pikachu|Pikachu, L50, M|100/100',
          '|switch|p2a: Eevee|Eevee, L50, F|100/100',
          '|turn|1',
        ].join('\n'),
        [
          '|t:|2',
          '|move|p1a: Pikachu|Splash|p1a: Pikachu',
          '|-nothing',
          '|move|p2a: Eevee|Splash|p2a: Eevee',
          '|-nothing',
          '|upkeep',
          '|turn|2',
        ].join('\n'),
      ];
      await expect(new Runner({}).process(stream, 'p1')).resolves.toBeUndefined();
    } finally {
      Date.now = realNow;
    }
  });
});
