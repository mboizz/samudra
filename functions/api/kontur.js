/* Cloudflare Pages: /api/kontur memakai fungsi yang sama dengan Netlify (src/kontur.edge.js) */
import h from '../../src/kontur.edge.js';
export const onRequestGet=c=>h(c.request);
