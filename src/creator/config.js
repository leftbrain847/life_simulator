// Create-a-Neighbor's tunables (pure data). model.js and the UI read these; nothing in the creator hard-codes them.
import { PEOPLE_CONFIG } from '../render/people/config.js';

const P = PEOPLE_CONFIG;
export const CREATOR = {
  maxMembers: 8,
  funds: 20000,
  /** what "add" offers, in order: the life stage and how it reads */
  kinds: [
    { age: 'adult', label: 'Adult', icon: '🧑' },
    { age: 'teen', label: 'Teen', icon: '🧒' },
    { age: 'child', label: 'Child', icon: '👧' },
    { age: 'elder', label: 'Elder', icon: '🧓' },
  ],
  ages: ['child', 'teen', 'adult', 'elder'],
  /** a household needs one grown-up */
  grownUps: ['adult', 'elder'],
  genders: [{ id: 'f', label: 'Woman' }, { id: 'm', label: 'Man' }, { id: 'x', label: 'Nonbinary' }],
  frames: [{ id: 'f', label: 'Softer frame' }, { id: 'm', label: 'Broader frame' }],
  /** relation kinds between two members: what A is to B, and what that makes B to A */
  relations: {
    spouse: { label: 'Spouse', back: 'spouse', grown: true },
    partner: { label: 'Partner', back: 'partner', grown: true },
    parent: { label: 'Parent of', back: 'child' },
    child: { label: 'Child of', back: 'parent' },
    sibling: { label: 'Sibling', back: 'sibling' },
    roommate: { label: 'Roommate', back: 'roommate' },
  },
  undoDepth: 60,
  wildness: { default: P.random.wildness, min: 0, max: 1, step: 0.05 },
  /** the tabs per member, and what each holds */
  tabs: [
    { id: 'body', label: 'Body' }, { id: 'face', label: 'Face' }, { id: 'hair', label: 'Hair' },
    { id: 'clothes', label: 'Clothes' }, { id: 'personality', label: 'Personality' },
  ],
  /** slider groups (3d_engine character control ids; ranges from PEOPLE_CONFIG.valueRange) */
  body: [
    { label: 'Shape', ids: ['height', 'weight', 'muscle', 'proportions'] },
    { label: 'Torso', ids: ['shoulders', 'chest', 'bust', 'waist', 'belly', 'torso_width'] },
    { label: 'Hips & legs', ids: ['hips', 'buttocks', 'thighs', 'calves', 'thigh_length'] },
    { label: 'Arms, neck, hands', ids: ['neck_length', 'neck_girth', 'upperarm_girth', 'upperarm_muscle', 'forearm_muscle', 'hand_size', 'foot_size'] },
  ],
  face: [
    { label: 'Head', ids: ['head_width', 'head_height', 'head_fat', 'head_round', 'head_square', 'head_oval', 'forehead_height'] },
    { label: 'Brow & cheeks', ids: ['brow_ridge', 'brow_height', 'brow_angle', 'cheekbones', 'cheek_fullness'] },
    { label: 'Jaw & chin', ids: ['jaw_width', 'chin_width', 'chin_length', 'chin_prominence', 'chin_pointed'] },
    { label: 'Eyes', ids: ['eye_size', 'eye_spacing', 'eye_height', 'eye_tilt', 'eye_open', 'eyelid_fold', 'epicanthus', 'eye_bags'] },
    { label: 'Nose', ids: ['nose_length', 'nose_width', 'nose_height', 'nose_bridge', 'nose_hump', 'nose_tip', 'nose_tip_width', 'nostrils', 'nose_volume'] },
    { label: 'Mouth', ids: ['mouth_width', 'mouth_height', 'upper_lip', 'lower_lip', 'mouth_corners', 'cupids_bow', 'dimples'] },
    { label: 'Ears', ids: ['ear_size', 'ear_out', 'ear_lobe', 'ear_pointed'] },
    { label: 'Skin details', ids: ['freckles', 'age_spots', 'skin_shine', 'blush', 'lips_mix', 'makeup_eyes'] },
  ],
  hair: [{ label: 'Cut', ids: ['hair_length', 'hair_volume', 'hair_curl', 'hair_wave', 'hair_lift', 'hair_fringe'] }, { label: 'Brows', ids: ['brow_thick', 'brow_arch'] }],
  /** face presets: values mixed into the look's face (the rest of the face is kept) */
  facePresets: [
    { id: 'soft', label: 'Soft', values: { cheek_fullness: 0.5, jaw_width: -0.3, chin_pointed: 0.2, eye_size: 0.3, nose_width: -0.2 } },
    { id: 'angular', label: 'Angular', values: { cheekbones: 0.7, jaw_width: 0.5, chin_prominence: 0.4, cheek_fullness: -0.4, brow_ridge: 0.3 } },
    { id: 'round', label: 'Round', values: { head_round: 0.8, cheek_fullness: 0.7, chin_length: -0.3, nose_tip: 0.3 } },
    { id: 'long', label: 'Long', values: { head_oval: 0.8, head_height: 0.4, chin_length: 0.5, nose_length: 0.3 } },
    { id: 'heart', label: 'Heart', values: { forehead_height: 0.3, cheekbones: 0.5, chin_pointed: 0.7, jaw_width: -0.4 } },
    { id: 'square', label: 'Square', values: { head_square: 0.8, jaw_width: 0.6, chin_width: 0.5 } },
  ],
  /** the faces of a slider: its label from the id (underscores to spaces), unless named here */
  labels: { b_head: 'Head size', proportions: 'Proportions', eye_open: 'Eye openness', epicanthus: 'Inner eye fold', cupids_bow: "Cupid's bow", lips_mix: 'Lip colour', makeup_eyes: 'Eye makeup', skin_shine: 'Shine' },
  palettes: P.palettes,
  /** the stage: phone below this width (px), stage on top and a bottom sheet */
  phoneBelow: 760,
  stage: { turn: 0.35, faceTabs: ['face'], idleSpin: 0.25, spinAfter: 3 },
};
