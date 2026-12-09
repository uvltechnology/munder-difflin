import type { CustomAvatar } from '@shared/avatars';

// The Logica cast. Every recipe is matched to its roster illustration
// (assets/logica-roster/*.png, assets/logica-team.png): skin tone, hair colour
// and length, garment, trim and trouser colours were sampled from the art, so
// the 18x32 walking sprite on the floor reads as the same person as the
// portrait on the card. Edit the art and these together.

const STAMP = '2026-12-05T00:00:00Z';

export const LOGICA_AVATARS: readonly CustomAvatar[] = [
  {
    // Short dark-brown bob, white shirt under a navy blazer with teal trim, navy trousers.
    id: 'logica-office-manager',
    name: 'Sumeragi',
    recipe: {
      skin: 'light', face: 'oval', eyes: 'lashed', brow: 'soft', mouth: 'smile',
      hair: 'styleFrame', hairc: [52, 36, 40], hairargs: { part: 'L', length: 13, vol: 1 },
      cloth: 'blazer_w', c1: [30, 46, 72], c2: [244, 242, 236], pants: [30, 36, 58],
      shoes: [28, 26, 34], extras: ['pearls', 'clipboard']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Swept-up black hair, teal polo with white collar trim, black trousers.
    id: 'logica-sales-assistant',
    name: 'Lockon',
    recipe: {
      skin: 'tan', face: 'square', eyes: 'normal', brow: 'thick', mouth: 'grin',
      hair: 'styleMessy', hairc: [24, 20, 26], hairargs: { length: 6 },
      cloth: 'polo', c1: [18, 112, 116], c2: [226, 240, 236], pants: [40, 38, 46],
      shoes: [30, 28, 34], extras: ['headset', 'thumbsUp']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Hair up in a bun, plum blazer over a cream top, black trousers.
    id: 'logica-production-coordinator',
    name: 'Louise',
    recipe: {
      skin: 'light', face: 'heart', eyes: 'lashed', brow: 'soft', mouth: 'smile',
      hair: 'styleBun', hairc: [58, 36, 44],
      cloth: 'blazer_w', c1: [92, 32, 62], c2: [240, 226, 206], pants: [38, 37, 45],
      shoes: [28, 26, 34], extras: ['pearls', 'tablet']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Long wavy brown hair, round glasses, teal cardigan over cream, dark trousers.
    id: 'logica-feldt', name: 'Feldt',
    recipe: {
      skin: 'light', face: 'oval', eyes: 'normal', brow: 'soft', mouth: 'grin', glasses: true,
      hair: 'styleFrame', hairc: [96, 62, 58], hairargs: { part: 'L', length: 17, vol: 2 },
      cloth: 'cardigan', c1: [26, 128, 128], c2: [236, 226, 222], pants: [58, 50, 60],
      shoes: [28, 26, 34], extras: ['pearls', 'papers']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Black side-swept hair, navy vest over a teal shirt, dark plum trousers.
    id: 'logica-mileina', name: 'Mileina',
    recipe: {
      skin: 'light', face: 'square', eyes: 'normal', brow: 'thick', mouth: 'smile',
      hair: 'styleFloppy', hairc: [34, 28, 38],
      cloth: 'blazer_tee', c1: [58, 128, 128], c2: [44, 42, 68], pants: [54, 40, 56],
      shoes: [112, 70, 48], extras: ['purpleClipboard']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Long wavy chestnut hair, purple glasses, cream blazer over a purple top, purple trousers.
    id: 'logica-tieria', name: 'Tieria',
    recipe: {
      skin: 'light', face: 'heart', eyes: 'normal', brow: 'arched', mouth: 'grin', glasses: true,
      hair: 'styleFrame', hairc: [92, 56, 60], hairargs: { part: 'L', length: 19, vol: 2 },
      cloth: 'blazer_w', c1: [226, 214, 198], c2: [128, 62, 168], pants: [78, 42, 100],
      shoes: [28, 26, 34], extras: ['purpleFrames', 'hoops', 'magnifier']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Messy black hair, lilac hoodie, charcoal cargo trousers.
    id: 'logica-lichty', name: 'Lichty',
    recipe: {
      skin: 'light', face: 'oval', eyes: 'normal', brow: 'flat', mouth: 'grin',
      hair: 'styleMessy', hairc: [40, 30, 42], hairargs: { length: 7 },
      cloth: 'hoodie', c1: [176, 120, 206], pants: [52, 44, 56],
      shoes: [200, 176, 234], extras: ['phone']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Black hair up in a high ponytail (swung over the shoulder), indigo blazer over white, deep plum trousers.
    id: 'logica-wang-liu-mei', name: 'Wang Liu Mei',
    recipe: {
      skin: 'light', face: 'oval', eyes: 'lashed', brow: 'soft', mouth: 'smile',
      hair: 'styleShort', hairc: [46, 36, 54], hairargs: { part: 'L' },
      cloth: 'blazer_w', c1: [54, 48, 106], c2: [244, 242, 246], pants: [50, 40, 62],
      shoes: [28, 26, 34], extras: ['ponytail', 'pearls', 'notebook']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Short black hair and goatee, grey polo with a purple collar, navy trousers.
    id: 'logica-aeolia', name: 'Aeolia',
    recipe: {
      skin: 'tan', face: 'square', eyes: 'normal', brow: 'thick', mouth: 'smile',
      hair: 'styleShort', hairc: [36, 28, 40], hairargs: { part: 'L' },
      cloth: 'polo', c1: [84, 86, 112], c2: [128, 92, 190], pants: [38, 34, 52],
      shoes: [140, 104, 200], extras: ['chartTablet', 'chinBeard']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Wavy dark-brown hair, black hoodie with purple trim, black cargo trousers.
    id: 'logica-ian', name: 'Ian',
    recipe: {
      skin: 'light', face: 'oval', eyes: 'normal', brow: 'flat', mouth: 'smile',
      hair: 'styleFloppy', hairc: [72, 50, 54],
      cloth: 'hoodie', c1: [38, 32, 44], pants: [44, 38, 50],
      shoes: [140, 104, 200], extras: ['headphonesNeck', 'laptop']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Brown bob with bangs, lilac cardigan over white, black trousers.
    id: 'logica-graham', name: 'Graham',
    recipe: {
      skin: 'light', face: 'heart', eyes: 'lashed', brow: 'soft', mouth: 'grin',
      hair: 'styleFrame', hairc: [88, 58, 58], hairargs: { part: 'L', length: 13, vol: 1 },
      cloth: 'cardigan', c1: [172, 124, 214], c2: [226, 222, 226], pants: [44, 38, 46],
      shoes: [28, 26, 34], extras: ['pearls', 'purpleClipboard']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Big dark-plum curls, plum blazer over cream, wide plum trousers.
    id: 'logica-marina', name: 'Marina',
    recipe: {
      skin: 'light', face: 'oval', eyes: 'lashed', brow: 'arched', mouth: 'grin',
      hair: 'styleFrame', hairc: [70, 36, 60], hairargs: { part: 'L', length: 18, vol: 3 },
      cloth: 'blazer_w', c1: [112, 40, 80], c2: [236, 224, 206], pants: [58, 38, 56],
      shoes: [28, 26, 34], extras: ['hoops', 'swatches']
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
  {
    // Spiky black hair, royal-blue blazer over a white tee, navy trousers.
    id: 'logica-setsuna', name: 'Setsuna',
    recipe: {
      skin: 'light', face: 'oval', eyes: 'normal', brow: 'flat', mouth: 'smile',
      hair: 'styleSpiky', hairc: [24, 24, 34], cloth: 'blazer_tee',
      c1: [52, 66, 168], c2: [242, 244, 249], pants: [48, 46, 88],
      shoes: [34, 32, 42]
    },
    createdAt: STAMP,
    updatedAt: STAMP
  },
];
