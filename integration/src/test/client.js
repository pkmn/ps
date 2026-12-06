'use strict';

const assert = require('assert').strict;

const client = require('@pkmn/client');
const {Generations, toID} = require('@pkmn/data');
const {Protocol} = require('@pkmn/protocol');
const {Verifier} = require('@pkmn/protocol/verifier');
const sim = require('@pkmn/sim');
const {ExhaustiveRunner} = require('@pkmn/sim/tools');
const view = require('@pkmn/view');

// smogon/pokemon-showdown-client expects to be run in a Browser window and like
// smogon/pokemon-showdown, tramples all over the global namespace. As such, both projects cannot
// be loaded together (eg. both assign `globals.Dex` to different objects which do not have
// compatible interfaces).
const PSC = '../../../vendor/pokemon-showdown-client/play.pokemonshowdown.com';

/* global Battle, BattleTextParser */
const window = global;
{
  window.BattleStatusAnims = {};
  window.BattleTeambuilderTable =
    require(`${PSC}/data/teambuilder-tables.js`).BattleTeambuilderTable;
  window.BattleAbilities = require(`${PSC}/data/abilities.js`).BattleAbilities;
  window.BattleItems = require(`${PSC}/data/items.js`).BattleItems;
  window.BattleMovedex = require(`${PSC}/data/moves.js`).BattleMovedex;
  window.BattleAliases = require(`${PSC}/data/aliases.js`).BattleAliases;
  window.BattlePokedex = require(`${PSC}/data/pokedex.js`).BattlePokedex;
  window.BattleTypeChart = require(`${PSC}/data/typechart.js`).BattleTypeChart;

  require(`${PSC}/js/battle-dex-data.js`);
  global.BattleText = require(`${PSC}/data/text/en.js`).BattleText;
  require(`${PSC}/js/battle-dex.js`);
  require(`${PSC}/js/battle-scene-stub.js`);
  require(`${PSC}/js/battle-text-parser.js`);
  require(`${PSC}/js/battle.js`);
}

// PS does not call scene.log.add for certain message types (sigh) - this usually would not be too
// important because they don't show up in the log, but this can effect the curLineSection (log
// processing is unfortunately stateful) and result in different output.
const UNLOGGED = new Set(['upkeep']);

const WEATHERS = {
  sandstorm: 'sand',
  sunnyday: 'sun',
  raindance: 'rain',
  hail: 'hail',
  snowscape: 'snow',
  desolateland: 'harshsunshine',
  primordialsea: 'heavyrain',
  deltastream: 'strongwinds',
};

const TERRAINS = new Set(['electricterrain', 'grassyterrain', 'psychicterrain', 'mistyterrain']);

function verifyBattle(pkmn, ps) {
  assert.equal(pkmn.gen.num, ps.gen);
  assert.equal(pkmn.turn, Math.max(0, ps.turn));
  assert.equal(pkmn.gameType, ps.gameType);
  assert.equal(pkmn.speciesClause, ps.speciesClause);
  assert.equal(pkmn.lastMove, ps.lastMove);

  assert.equal(pkmn.field.weatherState.id, WEATHERS[ps.weather] || '');
  if (ps.weather) {
    assert.equal(pkmn.field.weatherState.minDuration, ps.weatherMinTimeLeft);
    assert.equal(pkmn.field.weatherState.maxDuration, ps.weatherTimeLeft);
  }

  const psPseudo = {};
  let psTerrain = null;
  for (const [name, minDuration, maxDuration] of ps.pseudoWeather) {
    const id = toID(name);
    if (TERRAINS.has(id)) {
      psTerrain = {id: id.slice(0, -7), minDuration, maxDuration};
    } else {
      psPseudo[id] = {id, minDuration, maxDuration};
    }
  }
  if (psTerrain) {
    assert.deepStrictEqual(pkmn.field.terrainState, psTerrain);
  } else {
    assert.equal(pkmn.field.terrainState.id, '');
  }
  assert.deepStrictEqual(pkmn.field.pseudoWeather, psPseudo);

  assert.equal(pkmn.sides.length, ps.sides.length);
  for (let i = 0; i < pkmn.sides.length; i++) {
    verifySide(pkmn.sides[i], ps.sides[i]);
  }
}

function verifySide(pkmn, ps) {
  assert.equal(pkmn.name, ps.name);
  assert.equal(pkmn.id, ps.id);
  assert.equal(pkmn.totalPokemon, ps.totalPokemon);
  assert.equal(pkmn.faints, ps.faintCounter);

  const psSC = {};
  for (const [id, [name, level, minDuration, maxDuration]] of Object.entries(ps.sideConditions)) {
    psSC[id] = {name, level, minDuration, maxDuration};
  }
  const pkmnSC = {};
  for (const [id, {name, level, minDuration, maxDuration}] of Object.entries(pkmn.sideConditions)) {
    pkmnSC[id] = {name, level, minDuration, maxDuration};
  }
  assert.deepStrictEqual(pkmnSC, psSC);

  assert.deepStrictEqual(
    pkmn.active.map(p => (p ? p.originalIdent : null)),
    ps.active.map(p => (p ? p.ident : null))
  );
  assert.equal(pkmn.team.length, ps.pokemon.length);
  for (let i = 0; i < pkmn.team.length; i++) {
    verifyPokemon(pkmn.team[i], ps.pokemon[i]);
  }
}

function verifyPokemon(pkmn, ps) {
  assert.equal(pkmn.name, ps.name);
  assert.equal(pkmn.baseSpeciesForme, ps.speciesForme);
  assert.equal(
    pkmn.speciesForme,
    ps.volatiles.formechange ? ps.volatiles.formechange[1] : ps.speciesForme
  );
  assert.equal(pkmn.details, ps.details);
  assert.equal(pkmn.searchid, ps.searchid);
  assert.equal(pkmn.level, ps.level);
  assert.equal(pkmn.gender, ps.gender);
  assert.equal(pkmn.shiny, ps.shiny);
  assert.equal(pkmn.slot, ps.slot);
  assert.equal(pkmn.fainted, ps.fainted);
  if (pkmn.maxhp > 0) {
    assert.equal(pkmn.hp, ps.hp);
    assert.equal(pkmn.maxhp, ps.maxhp);
    assert.equal(pkmn.hpcolor, ps.hpcolor);
  }
  assert.equal(pkmn.status || '', ps.status === '???' ? '' : ps.status);
  assert.deepStrictEqual(pkmn.statusState, ps.statusData);

  const filterBoosts = boosts => {
    const out = {};
    for (const [k, v] of Object.entries(boosts)) {
      if (v) out[k === 'spc' ? 'spa' : k] = v;
    }
    return out;
  };
  assert.deepStrictEqual(filterBoosts(pkmn.boosts), filterBoosts(ps.boosts));

  assert.equal(pkmn.ability, ps.ability === '(suppressed)' ? '' : toID(ps.ability));
  assert.equal(pkmn.baseAbility, toID(ps.baseAbility));
  const psEffectiveAbility = ps.effectiveAbility();
  assert.equal(
    pkmn.effectiveAbility(),
    psEffectiveAbility === '(suppressed)' || psEffectiveAbility === 'As One'
      ? ''
      : toID(psEffectiveAbility)
  );

  if (ps.item === '(exists)' || ps.item === '(mail)') {
    assert.equal(pkmn.hasItem(), true);
  } else {
    assert.equal(pkmn.item, toID(ps.item));
  }
  assert.equal(pkmn.itemEffect, ps.itemEffect);
  assert.equal(pkmn.lastItem, toID(ps.prevItem));
  assert.equal(pkmn.lastItemEffect, ps.prevItemEffect);

  assert.equal(pkmn.terastallized || '', ps.terastallized);
  if (pkmn.isActive() && !(pkmn.side.battle.gen.num === 1 && !pkmn.lastMove)) {
    assert.equal(pkmn.lastMove, ps.lastMove);
  }
  assert.equal(pkmn.timesAttacked, ps.timesAttacked);

  assert.deepStrictEqual(
    pkmn.moveSlots.map(m => [(m.virtual ? '*' : '') + m.name, m.ppUsed]),
    ps.moveTrack
  );

  const normalizeVolatile = v => {
    if (v.startsWith('perish')) return 'perishsong';
    if (v.startsWith('stockpile')) return 'stockpile';
    if (v.startsWith('protosynthesis')) return 'protosynthesis';
    if (v.startsWith('quarkdrive')) return 'quarkdrive';
    return v;
  };
  const psVolatiles = Array.from(new Set([
    ...Object.keys(ps.volatiles),
    ...Object.keys(ps.turnstatuses),
    ...Object.keys(ps.movestatuses),
  ].map(normalizeVolatile))).sort();
  assert.deepStrictEqual(Object.keys(pkmn.volatiles).sort(), psVolatiles);

  if (pkmn.speciesForme) {
    assert.equal(pkmn.isGrounded(), ps.isGrounded());
    assert.deepStrictEqual(
      pkmn.addedType ? pkmn.types.concat(pkmn.addedType) : pkmn.types,
      ps.getTypeList()
    );
  }
}

class Runner {
  constructor(options) {
    this.format = options.format;

    this.prng = (options.prng && !Array.isArray(options.prng))
      ? options.prng : new sim.PRNG(options.prng);
    this.p1options = options.p1options;
    this.p2options = options.p2options;

    this.error = !!options.error;
  }

  async run() {
    const output = [];
    const game = this.runGame(output);
    return !this.error ? game : game.catch(err => {
      console.log(`\n${output.join('\n')}\n`);
      throw err;
    });
  }

  async runGame(output) {
    const streams = sim.BattleStreams.getPlayerStreams(new sim.BattleStreams.BattleStream());

    const spec = {formatid: this.format, seed: this.prng.getSeed()};
    const p1spec = {name: 'Bot 1', ...this.p1options};
    const p2spec = {name: 'Bot 2', ...this.p2options};

    const tee1 = new TeedStream(streams.p1);
    const tee2 = new TeedStream(streams.p2);

    const p1 = this.p1options.createAI(tee1, {
      seed: this.newSeed(), move: 0.7, mega: 0.6, ...this.p1options,
    }).start();
    const p2 = this.p2options.createAI(tee2, {
      seed: this.newSeed(), move: 0.7, mega: 0.6, ...this.p2options,
    }).start();

    const start = streams.omniscient.write(
      `>start ${JSON.stringify(spec)}\n` +
      `>player p1 ${JSON.stringify(p1spec)}\n` +
      `>player p2 ${JSON.stringify(p2spec)}`
    );

    const all = [
      [streams.omniscient, 'p1'], [streams.omniscient, 'p2'],
      [streams.spectator, 'p1'], [streams.spectator, 'p2'],
      [tee1.sink, 'p1'], [tee1.sink, 'p2'],
      [tee2.sink, 'p1'], [tee2.sink, 'p2'],
    ];
    const [stream, perspective] = this.prng.sample(all);
    await this.process(stream, perspective, output);

    return Promise.all([streams.p2.writeEnd(), p1, p2, start]);
  }

  async process(stream, perspective, output) {
    const ps = {battle: new Battle(), parser: new BattleTextParser(perspective), log: ''};
    ps.battle.scene.log = {
      add: (args, kwArgs) => {
        ps.log += ps.parser.parseArgs(args, kwArgs || {});
      },
    };

    const gens = new Generations(sim.Dex, Verifier.EXISTS);
    const battle = new client.Battle(gens);
    const formatter = new view.LogFormatter(perspective, battle);
    const pkmn = {battle, formatter, log: ''};

    for await (const chunk of stream) {
      if (output) output.push(chunk);

      for (const line of chunk.split('\n')) {
        const v = new Verifier(battle.gen, true).verifyLine(line);
        assert(!v, `Invalid protocol: '${line}'`);

        // FIXME: workaround for crash in smogon/pokemon-showdown-client's animateMove...
        ps.battle.seeking = Infinity;
        // Battle#add -> Battle#nextStep yields via setTimeout if a step takes >300ms (and never
        // resumes because BattleSceneStub#interruptionCount is NaN), leaving atQueueEnd=false and
        // dropping all later lines. Step synchronously instead.
        if (line) {
          ps.battle.stepQueue.push(line);
          ps.battle.run(line);
          ps.battle.currentStep++;
        }

        const {args, kwArgs} = Protocol.parseBattleLine(line);
        if (!UNLOGGED.has(args[0])) pkmn.log += pkmn.formatter.formatText(args, kwArgs);
        battle.add(args, kwArgs);
      }

      assert.deepStrictEqual(pkmn.log, ps.log);
      if (!pkmn.battle.request) verifyBattle(pkmn.battle, ps.battle);
      pkmn.log = '';
      ps.log = '';
    }
  }

  // Same as PRNG#generatedSeed, only deterministic.
  // NOTE: advances this.prng's seed by 4.
  newSeed() {
    return [
      Math.floor(this.prng.random() * 0x10000),
      Math.floor(this.prng.random() * 0x10000),
      Math.floor(this.prng.random() * 0x10000),
      Math.floor(this.prng.random() * 0x10000),
    ];
  }
}

class TeedStream extends sim.Streams.ObjectReadWriteStream {
  constructor(source) {
    super();
    this.source = source;
    this.sink = new sim.Streams.ObjectReadStream({
      read() {},
    });
  }

  async _read() {
    const data = await this.source.read();

    if (data) {
      this.push(data);
      this.sink.push(data);
    } else {
      this.pushEnd();
      this.sink.pushEnd();
    }
  }

  write(data) {
    this.source.write(data);
  }
}

class ClientExhaustiveRunner extends ExhaustiveRunner {
  constructor(options) {
    super({...options, runner: o => new Runner(o).run()});
  }
}

exports.ExhaustiveRunner = ClientExhaustiveRunner;
exports.Runner = Runner;
exports.UNLOGGED = UNLOGGED;
