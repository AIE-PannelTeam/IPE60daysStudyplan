import { api, frame } from './common.js';
frame(null);
api('me').then(r => frame(r.me));
