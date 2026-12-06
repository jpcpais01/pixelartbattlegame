/** Registry of hero skin art (tools/pix/skins/<hero>.ts). Runtime data (names, rarity, effect colours) lives in src/data/skins.ts. */
import type { HeroSkins } from './kit';
import garrick from './garrick';
import valka from './valka';
import vex from './vex';
import mirelle from './mirelle';
import korrin from './korrin';
import lirael from './lirael';
import seren from './seren';
import oakheart from './oakheart';
import sol from './sol';
import astra from './astra';
import pip from './pip';
import kira from './kira';
import morwen from './morwen';
import brakka from './brakka';
import nyra from './nyra';
import tobin from './tobin';
import zahra from './zahra';
import glim from './glim';
import fenn from './fenn';
import akane from './akane';
import wren from './wren';
import gorrum from './gorrum';
import ren from './ren';
import drakhar from './drakhar';
import chronia from './chronia';

export const SKIN_ART: Record<string, HeroSkins> = Object.fromEntries([garrick, valka, vex, mirelle, korrin, lirael, seren, oakheart, sol, astra, pip, kira, morwen, brakka, nyra, tobin, zahra, glim, fenn, akane, wren, gorrum, ren, drakhar, chronia].map((s) => [s.hero, s]));
