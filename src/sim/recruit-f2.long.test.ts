import { it } from 'vitest';
import { LAYOUT } from './config';
import { expectRecruitment } from './recruitment.fixtures';

it('one trail from F2 recruits the colony', () => { expectRecruitment(LAYOUT, LAYOUT.sources[1]); });
