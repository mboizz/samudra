/* Cloudflare Pages: /api/zona memakai fungsi yang sama dengan Netlify (src/zona.edge.js) */
import h from '../../src/zona.edge.js';
export const onRequestGet=c=>h(c.request);
