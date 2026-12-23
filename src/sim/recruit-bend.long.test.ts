import { it } from 'vitest';
import { type Layout } from './config';
import { expectRecruitment } from './recruitment.fixtures';

const layout: Layout = { sources: [{ id: 'A', kind: 'fruit', x: 32, z: 0.5, units: 12, raised: false }], obstacles: [{ x: 16, z: 2, r: 6 }] };
it('a trail bent round an obstacle recruits the colony', () => { expectRecruitment(layout, layout.sources[0]); });
