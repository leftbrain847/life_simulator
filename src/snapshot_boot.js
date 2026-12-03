// First import of main.js. In the one-file snapshot build (vite.snapshot.config.js sets VITE_SNAPSHOT) it unpacks the
// embedded assets and limits the people to those embedded, before any module draws anyone; in every other build the
// branch is compiled away and this file is empty.
import * as THREE from 'three';
import { installEmbedded, embeddedPersons } from './app/snapshot_assets.js';
import { limitPersons } from './render/people/spec.js';

if (import.meta.env.VITE_SNAPSHOT) {
  const manifest = await installEmbedded(document, THREE);
  if (manifest) {
    const missing = limitPersons(embeddedPersons(manifest));
    if (missing.length) console.warn('snapshot: default looks borrow from people not embedded:', missing.join(', '));
  }
}
