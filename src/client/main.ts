/** The only script every page loads. Small on purpose: the pieces fetch their own code when somebody comes near them. */
import { live, type Start } from '../lib/live';
import { clips } from './clips';
import { copy } from './copy';
import { fly } from './fly';
import { row } from './row';
import { theme } from './theme';

const pieces = import.meta.glob<{ start: Start }>('../showcases/*/live.ts');

theme();
clips();
copy();
fly();
row();
live((name) => pieces[`../showcases/${name}/live.ts`]);
