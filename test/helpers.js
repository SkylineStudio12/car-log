import { readFileSync } from 'node:fs';
export const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/synthetic.json', import.meta.url), 'utf8'));
export const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
