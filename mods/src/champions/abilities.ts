import type {ModdedAbilityDataTable} from '@pkmn/sim';

export const Abilities: ModdedAbilityDataTable = {
	angershell: {
		inherit: true,
		onDamage(damage, target, source, effect) {
			this.effectState.checkedAngerShell = !(effect.effectType === "Move" && !effect.multihit);
		},
	},
	auraguard: {
		inherit: true,
		isNonstandard: null,
	},
	berserk: {
		inherit: true,
		onDamage(damage, target, source, effect) {
			this.effectState.checkedBerserk = !(effect.effectType === "Move" && !effect.multihit);
		},
	},
	dragonize: {
		inherit: true,
		isNonstandard: null,
	},
	eelevate: {
		inherit: true,
		isNonstandard: null,
	},
	emergencyexit: {
		inherit: true,
		onEmergencyExit(originalHp, target) {
			if (!target.hp || target.hp > target.maxhp / 2 || originalHp <= target.maxhp / 2) return;
			if (!this.canSwitch(target.side) || target.forceSwitchFlag || target.switchFlag) return;
			target.switchFlag = true;
			this.add('-activate', target, 'ability: Emergency Exit');
		},
	},
	firemane: {
		inherit: true,
		isNonstandard: null,
	},
	flashfire: {
		inherit: true,
		onEnd: undefined, // no inherit
		condition: {
			inherit: true,
			onModifyAtk(atk, attacker, defender, move) {
				if (move.type === 'Fire') {
					this.debug('Flash Fire boost');
					return this.chainModify(1.5);
				}
			},
			onModifySpA(atk, attacker, defender, move) {
				if (move.type === 'Fire') {
					this.debug('Flash Fire boost');
					return this.chainModify(1.5);
				}
			},
		},
	},
	healer: {
		inherit: true,
		desc: "50% chance this Pokemon's ally has its non-volatile status condition cured at the end of each turn.",
		shortDesc: "50% chance this Pokemon's ally has its status cured at the end of each turn.",
		onResidual(pokemon) {
			for (const allyActive of pokemon.adjacentAllies()) {
				if (allyActive.status && this.randomChance(1, 2)) {
					this.add('-activate', pokemon, 'ability: Healer');
					allyActive.cureStatus();
				}
			}
		},
	},
	megasol: {
		inherit: true,
		isNonstandard: null,
	},
	naturalcure: {
		inherit: true,
		onCheckShow: undefined, // no inherit
		onSwitchOut(pokemon) {
			if (!pokemon.status || pokemon.status === 'fnt') return;

			this.add('-curestatus', pokemon, pokemon.status, '[from] ability: Natural Cure', '[silent]');
			pokemon.clearStatus();
		},
	},
	piercingdrill: {
		inherit: true,
		isNonstandard: null,
	},
	regenerator: {
		inherit: true,
		onSwitchOut(pokemon) {
			if (pokemon.heal(pokemon.baseMaxhp / 3)) {
				this.add('-heal', pokemon, pokemon.getHealth, '[from] ability: Regenerator', '[silent]');
			}
		},
	},
	runaway: {
		inherit: true,
		onTrapPokemonPriority: -10,
		onTrapPokemon(pokemon) {
			pokemon.trapped = false;
		},
		onMaybeTrapPokemonPriority: -10,
		onMaybeTrapPokemon(pokemon) {
			pokemon.maybeTrapped = false;
		},
	},
	spicyspray: {
		inherit: true,
		isNonstandard: null,
	},
	stalwart: {
		inherit: true,
		desc: "This Pokemon's moves ignore substitutes and cannot be redirected to a different target by any effect.",
		shortDesc: "This Pokemon's moves ignore substitutes and cannot be redirected by any effect.",
		onModifyMove(move) {
			// most of the implementation is in Battle#getTarget
			move.tracksTarget = move.target !== 'scripted';
			move.flags.bypasssub = 1;
		},
	},
	toxicboost: {
		inherit: true,
		desc: "While this Pokemon is poisoned, the power of its physical attacks is multiplied by 2.",
		shortDesc: "While this Pokemon is poisoned, its physical attacks have 2× power.",
		onBasePower(basePower, attacker, defender, move) {
			if ((attacker.status === 'psn' || attacker.status === 'tox') && move.category === 'Physical') {
				return this.chainModify(2);
			}
		},
	},
	unseenfist: {
		inherit: true,
		shortDesc: "This Pokemon's contact moves ignore a target's protection and deal 1/4 the usual damage.",
		onModifyMove: undefined, // no inherit
		onHitProtect(source, target, move) {
			if (move.flags['contact']) {
				target.getMoveHitData(move).bypassProtect = this.effect;
				return false;
			}
		},
	},
	wimpout: {
		inherit: true,
		onEmergencyExit(originalHp, target) {
			if (!target.hp || target.hp > target.maxhp / 2 || originalHp <= target.maxhp / 2) return;
			if (!this.canSwitch(target.side) || target.forceSwitchFlag || target.switchFlag) return;
			target.switchFlag = true;
			this.add('-activate', target, 'ability: Wimp Out');
		},
	},
	commander: {
		inherit: true,
		desc: "If this Pokemon is a Tatsugiri and a Dondozo is an active ally, this Pokemon goes into the Dondozo's mouth. The Dondozo has its Attack, Special Attack, Speed, Defense, and Special Defense raised by 2 stages. During the effect, the Dondozo cannot be switched out, this Pokemon cannot select an action, and attacks targeted at this Pokemon will be redirected to the Dondozo, but it will still take indirect damage. If this Pokemon faints during the effect, a Pokemon can be switched in as a replacement but the Dondozo remains unable to be switched out. If the Dondozo faints during the effect, this Pokemon regains the ability to select an action.",
	},
};
