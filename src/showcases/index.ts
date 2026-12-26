import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import Apart from './apart/Piece.astro';
import Eyes from './eyes/Piece.astro';
import Leg from './leg/Piece.astro';
import Map_ from './map/Piece.astro';
import Owl from './owl/Piece.astro';
import Push from './push/Piece.astro';

/**
 * The live pieces a project page can show with `showcase: name`. Each folder has `Piece.astro` (what is there without a
 * script) and `live.ts` (what makes it move). `from` is the project it belongs to; its texts are in src/i18n under its name.
 */
export const showcases = {
  leg: { piece: Leg, from: 'potro' },
  owl: { piece: Owl, from: 'buho' },
  map: { piece: Map_, from: 'olivaw-car' },
  push: { piece: Push, from: 'estel' },
  eyes: { piece: Eyes, from: 'olivaw-eyes' },
  apart: { piece: Apart, from: 'olivaw-rover' },
} as const satisfies Record<string, { piece: AstroComponentFactory; from: string }>;

export type ShowcaseName = keyof typeof showcases;
export const isShowcase = (name: string): name is ShowcaseName => name in showcases;
