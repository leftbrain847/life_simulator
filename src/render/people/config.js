// Tunables for Neighbors' looks and figures (pure data). spec.js, figure.js and people.js read these.

// The body and face shapes a look may carry (3d_engine character control ids), grouped for randomising and the creator.
const BODY = ['height', 'weight', 'muscle', 'gender', 'proportions', 'shoulders', 'chest', 'bust', 'waist', 'belly', 'hips', 'buttocks',
  'torso_width', 'neck_length', 'neck_girth', 'upperarm_girth', 'upperarm_muscle', 'forearm_muscle', 'thighs', 'calves', 'thigh_length', 'hand_size', 'foot_size'];
const FACE = ['head_width', 'head_height', 'head_fat', 'head_round', 'head_square', 'head_oval', 'forehead_height', 'brow_ridge', 'brow_height', 'brow_angle',
  'cheekbones', 'cheek_fullness', 'jaw_width', 'chin_width', 'chin_length', 'chin_prominence', 'chin_pointed',
  'face_african', 'face_asian', 'face_european',
  'eye_size', 'eye_spacing', 'eye_height', 'eye_tilt', 'eye_open', 'eyelid_fold', 'epicanthus', 'eye_bags',
  'nose_length', 'nose_width', 'nose_height', 'nose_bridge', 'nose_hump', 'nose_tip', 'nose_tip_width', 'nostrils', 'nose_volume',
  'mouth_width', 'mouth_height', 'upper_lip', 'lower_lip', 'mouth_corners', 'cupids_bow', 'dimples',
  'ear_size', 'ear_out', 'ear_lobe', 'ear_pointed'];
const HAIRV = ['hair_length', 'hair_volume', 'hair_curl', 'hair_wave', 'hair_lift', 'hair_fringe', 'brow_thick', 'brow_arch'];
const SKIN = ['freckles', 'skin_shine', 'blush', 'makeup_eyes', 'lips_mix', 'nails_mix', 'age_spots'];

export const PEOPLE_CONFIG = {
  bodyIds: BODY, faceIds: FACE, hairIds: HAIRV, skinIds: SKIN,
  lookValueIds: new Set([...BODY, ...FACE, ...HAIRV, ...SKIN]),
  lookColorIds: new Set(['lips', 'blush_color', 'makeup_color', 'nails']),
  /** Slider range a look may hold per id (default: the human range and a little past it). */
  valueRange: {
    _: [-1.5, 1.5],
    face_african: [0, 1.2], face_asian: [0, 1.2], face_european: [0, 1.2], head_round: [0, 1.2], head_square: [0, 1.2], head_oval: [0, 1.2], chin_pointed: [0, 1.2], ear_pointed: [0, 1.5],
    hair_length: [0.4, 1.8], hair_volume: [-0.02, 0.06], hair_curl: [0, 1], hair_wave: [0, 1], hair_lift: [-0.02, 0.05], hair_fringe: [0.3, 1.8],
    brow_thick: [0.4, 2.5], brow_arch: [-1, 2],
    freckles: [0, 1], skin_shine: [0, 1], blush: [0, 1], makeup_eyes: [0, 1], lips_mix: [0, 1], nails_mix: [0, 1], age_spots: [0, 1],
  },
  defaults: { skin: '#c99a76', hair: { f: 'bob', m: 'side_part' }, hairColor: '#4a3426', eyes: '#5b4632' },
  /** Below this skin lightness the deep-toned base body is used (its texture holds dark skin's detail). */
  toneSplit: 0.42,
  skinMix: 0.9,
  greyHair: '#cfcac2',
  browDarken: 0.25,
  /**
   * Life stages over a look: `values` are added to the look's own (after scaling the look's by `keep`), `scale` is the
   * figure's uniform scale, `grey` how far the hair greys.
   */
  stages: {
    child: { values: { age: -0.5, height: -0.2, b_head: 1.1 }, keep: 0.5, scale: 0.8, grey: 0 },
    teen: { values: { age: -0.42, height: -0.15 }, keep: 0.85, scale: 0.97, grey: 0 },
    adult: { values: {}, keep: 1, scale: 1, grey: 0 },
    elder: { values: { age: 0.75, head_age: 0.5, eye_bags: 0.4 }, keep: 1, scale: 0.98, grey: 0.85 },
  },
  /** Shape tweaks an occasion's outfit gets (athletic sleeves pushed up). */
  outfitShape: { athletic: { shirt_sleeve: 0.62 }, sleep: { suit_fit: 0.35, shirt_fit: 0.3 } },
  outfitDefaults: {
    everyday: { f: { style: 'tee', top: '#ef6f5e', bottom: '#3b5b85', accent: '#f2efe6', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' },
      m: { style: 'tee', top: '#a9adb3', bottom: '#3b5b85', accent: '#f2efe6', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' } },
    formal: { f: { style: 'tailored', top: '#2b2f3a', bottom: '#2b2f3a', accent: '#c9c3b0', pattern: 'plain', shoes: 'dress_shoes', shoesColor: '#1d1d22' },
      m: { style: 'suit', top: '#283048', bottom: '#283048', accent: '#c9c3b0', pattern: 'plain', shoes: 'oxfords', shoesColor: '#1d1d22' } },
    sleep: { f: { style: 'tee', top: '#c9d6e3', bottom: '#8fa3bf', accent: '#f4f1ea', pattern: 'plain', shoes: 'slippers', shoesColor: '#e9dccb' },
      m: { style: 'tee', top: '#9fb3c8', bottom: '#5d6f86', accent: '#e8e4dc', pattern: 'checks', shoes: 'slippers', shoesColor: '#e9dccb' } },
    athletic: { f: { style: 'tee', top: '#e0566b', bottom: '#23262e', accent: '#ffffff', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' },
      m: { style: 'tee', top: '#2f80c9', bottom: '#23262e', accent: '#ffffff', pattern: 'plain', shoes: 'sneakers', shoesColor: '#f4f4f2' } },
  },
  /** Which frames each style suits (randomise only; anyone can wear anything). */
  styleFrames: { tee: ['f', 'm'], knit: ['f', 'm'], jacket_jeans: ['m', 'f'], shirt_jeans: ['m', 'f'], overalls: ['m', 'f'], sundress: ['f'], shift_dress: ['f'], blouse_skirt: ['f'], suit: ['m'], tailored: ['f', 'm'] },
  shoesByKind: { everyday: ['sneakers', 'sneakers', 'sneakers', 'boots', 'loafers'], formal: ['oxfords', 'dress_shoes', 'loafers'], athletic: ['sneakers'], sleep: ['slippers'] },
  hairByFrame: { f: ['bob', 'curled_bob', 'ponytail', 'bun', 'braided_bun', 'crop', 'side_part'], m: ['crop', 'side_part', 'bald', 'crop', 'side_part'] },
  random: {
    wildness: 0.25,
    human: 0.75, // at wildness 0 a shape stays within this of ordinary
    touch: { body: 0.7, face: 0.55, hair: 0.35 },
    makeup: { f: 0.55, m: 0.05 }, freckles: 0.2, pattern: 0.12,
    patterns: ['stripes', 'checks', 'dots'], // what a random outfit may wear (pinstripe and plaid read old; the creator still offers them)
  },
  randomIds: { body: BODY.filter((x) => x !== 'gender' && x !== 'proportions'), face: FACE, hair: HAIRV.filter((x) => x !== 'hair_volume' && x !== 'hair_lift') },
  genes: { fromA: 0.3, fromB: 0.3, mutation: 0.12, skinSpread: 0.35, freckles: 0.6, skip: new Set(['lips_mix', 'blush', 'makeup_eyes', 'nails_mix']) },
  palettes: {
    skin: ['#f3d9c6', '#ebc6a8', '#e0b08c', '#d29d76', '#c08660', '#a8714d', '#966245', '#82533a', '#6e4530', '#5a3726'],
    hair: ['#14100d', '#2b1d15', '#4a3426', '#6b4a32', '#8c6440', '#b58a5a', '#d9b984', '#e8d6a8', '#9a3f22', '#c25a2c', '#8a8580', '#e6e2da'],
    hairAll: ['#14100d', '#4a3426', '#b58a5a', '#e8d6a8', '#c25a2c', '#e6e2da', '#2f5fd0', '#d0408a', '#3fae6a', '#7c5bc4', '#f2b6c9', '#4fb3bf'],
    eyes: ['#3b2a1e', '#5b4632', '#6b5a2b', '#4a6b3a', '#3b6b8a', '#6f8ea8', '#7a7a7a', '#2a2a2a'],
    lips: ['#b5525e', '#a0505a', '#c46a6a', '#8a3a48', '#d98b8b', '#7a3040', '#c9302c'],
    blush: ['#d0646a', '#e08a7a', '#c4567a', '#d99a8a'],
    // tops: white, heather grey, black, navy, sky, sage, olive, mustard, coral, red, pink, lilac, teal, rust, cream
    cloth: ['#f4f2ee', '#a9adb3', '#1e1e22', '#283048', '#8fb8de', '#9db59a', '#6b7247', '#d9a62e', '#ef6f5e', '#c9302c', '#f2b6c9', '#a99bd6', '#2f8f8a', '#b5532e', '#e8dcc4', '#2f80c9'],
    // bottoms: denim mid, dark and light, black jeans, khaki, grey, olive
    bottoms: ['#3b5b85', '#2e4467', '#6f8db5', '#1f2633', '#b9a77e', '#6b6f76', '#59603f'],
    shoes: ['#1d1d22', '#3b2f2a', '#6b4a32', '#e8e4dc', '#f4f4f2', '#7a1f3d', '#283048'],
  },
};
