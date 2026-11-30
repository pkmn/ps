import {Generations, ID} from '@pkmn/data';
import {Dex} from '@pkmn/dex';
import {DetailedPokemon, PokemonIdent, Username} from '@pkmn/protocol';

import {Battle} from '../index';

const GENS = new Generations(Dex);

// NOTE: tested exhaustively in integration/src/test/client.js
describe('Battle', () => {
  it.todo('#setTurn');
  it.todo('#updateToxicTurns');

  it('#parsePokemonId', () => {
    const battle = new Battle(GENS);

    let p = battle.parsePokemonId('p1');
    expect(p.name).toBe('');
    expect(p.siden).toBe(0);
    expect(p.slot).toBe(-1);
    expect(p.pokemonid).toBe('p1');

    p = battle.parsePokemonId('p2');
    expect(p.name).toBe('');
    expect(p.siden).toBe(1);
    expect(p.slot).toBe(-1);
    expect(p.pokemonid).toBe('p2');

    p = battle.parsePokemonId('p1: Gengar' as PokemonIdent);
    expect(p.name).toBe('Gengar');
    expect(p.siden).toBe(0);
    expect(p.slot).toBe(-1);
    expect(p.pokemonid).toBe('p1: Gengar');

    p = battle.parsePokemonId('p2: Mew' as PokemonIdent);
    expect(p.name).toBe('Mew');
    expect(p.siden).toBe(1);
    expect(p.slot).toBe(-1);
    expect(p.pokemonid).toBe('p2: Mew');

    p = battle.parsePokemonId('p1c: Rapidash' as PokemonIdent);
    expect(p.name).toBe('Rapidash');
    expect(p.siden).toBe(0);
    expect(p.slot).toBe(2);
    expect(p.pokemonid).toBe('p1: Rapidash');

    p = battle.parsePokemonId('p2x: Arcanine' as PokemonIdent);
    expect(p.name).toBe('p2x: Arcanine');
    expect(p.siden).toBe(-1);
    expect(p.slot).toBe(-1);
    expect(p.pokemonid).toBe('p2x: Arcanine');

    p = battle.parsePokemonId('p3: Foo' as PokemonIdent);
    expect(p.name).toBe('Foo');
    expect(p.siden).toBe(2);
    expect(p.slot).toBe(-1);
    expect(p.pokemonid).toBe('p3: Foo');
  });

  it.todo('#getSwitchedPokemon');
  it.todo('#rememberTeamPreviewPokemon');
  it.todo('#findCorrespondingPokemon');

  it('#getSide', () => {
    const battle = new Battle(GENS);
    expect(battle.getSide('p1')).toBe(battle.p1);
    expect(battle.getSide('p2')).toBe(battle.p2);

    expect(battle.getSide('p1: Pikachu')).toBe(battle.p1);
    expect(battle.getSide('p2: Gengar')).toBe(battle.p2);

    battle.p1.setName('Foo' as Username);
    battle.p2.setName('Bar' as Username);

    expect(battle.getSide('Foo')).toBe(battle.p1);
    expect(battle.getSide('bar')).toBe(battle.p2);

    expect(battle.getSide('What The F')).toEqual({name: 'What The F', id: 'WhatTheF'}); // WTF?
  });

  it.todo('#getPokemon');
  it.todo('#checkActive');

  it('#pokemonAt', () => {
    const battle = new Battle(GENS);
    expect(battle.pokemonAt('p1', 0)).toBeUndefined();

    const pokemon = battle.p1.addPokemon({ident: 'p1: Gengar'} as DetailedPokemon);
    battle.p1.active[0] = pokemon;
    expect(battle.pokemonAt('p1', 0)).toBe('p1: Gengar');
    expect(battle.pokemonAt('p1', 2)).toBeUndefined();
  });

  it.todo('#damagePercentage');

  it('#currentWeather', () => {
    const battle = new Battle(GENS);
    battle.field.setWeather('raindance' as ID);
    expect(battle.currentWeather()).toBe('rain');
  });

  it('#upkeep', () => {
    const battle = new Battle(GENS);
    battle.add('|gen|9');
    battle.add('|gametype|doubles');
    battle.add('|switch|p1a: Pikachu|Pikachu, L50|100/100');
    battle.add('|switch|p1b: Raichu|Raichu, L50|100/100');
    battle.add('|-block|p1a: Pikachu|Crafty Shield');
    battle.add('|faint|p1b: Raichu');
    battle.add('|drag|p1a: Pichu|Pichu, L50|100/100');
    expect(battle.p1.lastPokemon?.name).toBe('Pikachu');
    expect(battle.p1.sideConditions.craftyshield).toBeDefined();

    battle.add('|upkeep');
    expect(battle.p1.lastPokemon).toBeNull();
    expect(battle.p1.sideConditions.craftyshield).toBeUndefined();
  });

  it('|-heal|', () => {
    const battle = new Battle(GENS);
    battle.add('|gen|9');
    battle.add('|switch|p1a: Blissey|Blissey, L50|50/100');
    battle.add('|move|p1a: Blissey|Soft-Boiled|p1a: Blissey');
    battle.add('|-heal|p1a: Blissey|100/100');
    expect(battle.lastMove).toBe('softboiled');
  });

  it('#reset', () => {
    const battle = new Battle(GENS);
    const field = battle.field;
    field.setWeather('raindance' as ID);
    battle.turn = 10;
    battle.lastMove = 'healing-wish';

    battle.reset();

    expect(battle.turn).toBe(0);
    expect(battle.field.weather).toBeUndefined();
    expect(battle.field.weatherState.id).toBe('');
    expect(battle.lastMove).toBe('');
  });

  it('#destroy', () => {
    const battle = new Battle(GENS);

    const field = battle.field;
    const p1 = battle.p1;
    const p2 = battle.p2;

    battle.destroy();

    expect(field.battle).toBeNull();
    expect(battle.field).toBeNull();
    expect(p1.battle).toBeNull();
    expect(p2.battle).toBeNull();
    expect(battle.sides).toEqual([null, null]);
    expect(battle.p1).toBeNull();
    expect(battle.p2).toBeNull();
  });
});
