/* Cloudflare Pages: /api/cuaca memakai fungsi yang sama dengan Netlify (src/cuaca.edge.js) */
import h from '../../src/cuaca.edge.js';
export const onRequestGet=c=>h(c.request);
