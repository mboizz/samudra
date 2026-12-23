/* Cloudflare Pages: /api/bmkg memakai fungsi yang sama dengan Netlify (src/bmkg.edge.js) */
import h from '../../src/bmkg.edge.js';
export const onRequestGet=c=>h(c.request);
