/* Cloudflare Pages: /api/cmems memakai fungsi yang sama dengan Netlify (src/cmems.edge.js) */
import h from '../../src/cmems.edge.js';
export const onRequestGet=c=>h(c.request);
