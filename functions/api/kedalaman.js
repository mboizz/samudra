/* Cloudflare Pages: /api/kedalaman memakai fungsi yang sama dengan Netlify (src/kedalaman.edge.js) */
import h from '../../src/kedalaman.edge.js';
export const onRequestGet=c=>h(c.request);
