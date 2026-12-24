// Invented processes whose tab is a grid: one for each kind of column, and some that are too thin for one.
import { writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;

const bakery = (grid, items, more = []) => ({
  version: 1,
  lang: 'en',
  title: 'Morning baking at a small bakery',
  roles: [{ id: 'an', name: 'An' }, { id: 'binh', name: 'Binh' }, { id: 'chi', name: 'Chi' }, { id: 'dung', name: 'Dung' }],
  starts: [{ id: 's', name: 'Orders are in' }],
  steps: [
    { id: 'mix', name: 'Mix the dough', role: 'an', stage: 'Dough' },
    { id: 'proof', name: 'Let it rise', role: 'binh', stage: 'Dough' },
    { id: 'bake', name: 'Bake', role: 'chi', stage: 'Oven' },
    { id: 'slice', name: 'Slice and pack', role: 'dung', stage: 'Shop' },
    { id: 'sell', name: 'Put on the shelf', role: 'dung', stage: 'Shop' },
  ],
  ends: [{ id: 'e', name: 'Shop opens' }],
  connections: [{ from: 's', to: 'mix' }, { from: 'mix', to: 'proof' }, { from: 'proof', to: 'bake' }, { from: 'bake', to: 'slice' }, { from: 'slice', to: 'sell' }, { from: 'sell', to: 'e' }],
  tabs: [{ id: 'machines', name: 'Machines', question: 'Who can run which machine?', icon: 'tool', grid, items }, ...more],
});
const machine = (id, name, links) => ({ id, name, links, facts: [{ label: 'Kept', text: 'In the back room' }] });
const who = [
  machine('mixer', 'Spiral mixer', ['an', 'binh', 'chi']),
  machine('proofer', 'Proofing cabinet', ['binh', 'an']),
  machine('oven', 'Deck oven', ['chi']),
  machine('slicer', 'Bread slicer', ['dung', 'an']),
  machine('sealer', 'Bag sealer', ['dung']),
  machine('scale', 'Dough scale', ['an']),
  machine('old', 'Old mixer', ['mix']),
];
const long = 'A very long machine name that has to wrap, with many words in it';
const branches = [{ id: 'br', name: 'Branches', question: 'Which branches are there?', icon: 'place', items: ['North', 'South', 'East', 'West', 'Centre', 'Harbour', 'Airport', 'Old town'].map((n, i) => ({ id: `br${i}`, name: n, links: ['sell'] })) }];
const suppliers = ['Flour mill', 'Dairy', 'Egg farm', 'Fruit market', 'Packaging house'].map((n, i) => ({ id: `su${i}`, name: n, links: [`br${i}`, `br${(i + 2) % 8}`, ...(i ? [] : ['br1', 'br5'])] }));

const supplies = (d) => (Object.assign(d.tabs[0], { name: 'Suppliers', question: 'Who delivers to which branch?', icon: 'truck' }), d);
const cases = {
  'good-grid': bakery('roles', [...who, machine('long', long, ['an', 'binh', 'chi', 'dung'])]),
  'good-grid-steps': bakery('steps', [machine('f1', 'Order sheet', ['mix', 'bake']), machine('f2', 'Temperature log', ['proof', 'bake']), machine('f3', 'Allergen card', ['mix', 'slice', 'sell']), machine('f4', 'Price list', ['sell'])]),
  'good-grid-stages': bakery('stages', [machine('a', 'Apron', ['mix', 'bake', 'slice']), machine('g', 'Gloves', ['Oven', 'Shop']), machine('h', 'Hair net', ['Dough', 'Shop']), machine('k', 'Knife', ['slice'])]),
  'good-grid-tab': supplies(bakery('br', suppliers, branches)),
  // Too thin for a grid: the tool builds it, and says so.
  'thin-one-each': bakery('roles', [machine('a', 'Mixer', ['an']), machine('b', 'Oven', ['chi']), machine('c', 'Slicer', ['dung']), machine('d', 'Sealer', ['binh'])]),
  'thin-two-columns': bakery('roles', [machine('a', 'Mixer', ['an', 'binh']), machine('b', 'Oven', ['an', 'binh']), machine('c', 'Slicer', ['an']), machine('d', 'Sealer', ['binh'])]),
  'thin-three-rows': bakery('roles', [machine('a', 'Mixer', ['an', 'binh']), machine('b', 'Oven', ['binh', 'chi']), machine('c', 'Slicer', ['dung', 'an'])]),
};
for (const [name, data] of Object.entries(cases)) writeFileSync(`${here}${name}.json`, JSON.stringify(data, null, 2) + '\n');
