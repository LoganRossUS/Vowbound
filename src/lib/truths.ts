import type { Truth } from '../types'

/**
 * Your Truths reference seeds. The book's full truth text isn't in the extracted oracle
 * data, so — same precedent as the denizen matrix — these are original one-line gists of
 * each category's three directions, meant to be edited into your own truths. Rolling uses
 * the book's 1-33 / 34-66 / 67-100 split.
 */
export const DEFAULT_TRUTHS: Omit<Truth, 'id' | 'campaignId' | 'createdAt'>[] = [
  { title: 'The Old World', chosen: null, notes: '', options: [
    'The Old World fell to a slow doom of plague and famine.',
    'Your people fled ahead of an advancing horde.',
    'Why the crossing was made is lost to memory.',
  ] },
  { title: 'Iron', chosen: null, notes: '', options: [
    'The black iron stones scattered across the land are sacred waymarks.',
    'Vows are sworn on iron, and iron holds power over the sworn.',
    'Iron is just the metal that keeps you alive.',
  ] },
  { title: 'Legacies', chosen: null, notes: '', options: [
    'Elder ruins and relics of a people long gone dot the land.',
    'Ironlanders are not the first from the Old World to settle here.',
    'This land has been your people\'s for generations beyond counting.',
  ] },
  { title: 'Communities', chosen: null, notes: '', options: [
    'Folk cluster in isolated villages, wary of outsiders.',
    'Settlements trade and feud along old kinship lines.',
    'A few large communities anchor the land; everything between is wilds.',
  ] },
  { title: 'Leaders', chosen: null, notes: '', options: [
    'No rulers; order is kept village by village.',
    'Petty chiefs and warlords contest for power.',
    'Hereditary rulers hold sway over wide territories.',
  ] },
  { title: 'Defense', chosen: null, notes: '', options: [
    'Each community fends for itself with a levy of its own folk.',
    'Wardens ride circuit between the settlements.',
    'An ordered force stands guard over the people.',
  ] },
  { title: 'Mysticism', chosen: null, notes: '', options: [
    'Magic is superstition and trickery, nothing more.',
    'Magic is real but subtle, rare, and costly.',
    'Magic is potent, and its practitioners are feared or revered.',
  ] },
  { title: 'Religion', chosen: null, notes: '', options: [
    'The gods were left behind in the Old World; few still pray.',
    'Folk keep small rites for the spirits of land and sea.',
    'The gods are real, present, and demanding.',
  ] },
  { title: 'Firstborn', chosen: null, notes: '', options: [
    'The elder folk are long gone, or were never real.',
    'They endure in hidden places and want nothing of us.',
    'They live beside us, uneasily.',
  ] },
  { title: 'Beasts', chosen: null, notes: '', options: [
    'Monstrous beasts are travelers\' tales.',
    'Beasts of legend haunt the deep wilds.',
    'Monsters are a fact of life; every settlement bears scars.',
  ] },
  { title: 'Horrors', chosen: null, notes: '', options: [
    'The dead stay dead; horror stories are just stories.',
    'Something dark stirs where the veil is thin.',
    'The restless dead, and worse, walk the land openly.',
  ] },
]
