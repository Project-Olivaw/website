import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { LICENCE_IDS } from './lib/licences';

/** Text in one language for both, or one for each. */
export const words = z.union([z.string().min(1), z.strictObject({ en: z.string().min(1), es: z.string().min(1) })]);
export type Words = z.infer<typeof words>;

/** `yes` and `part` happened outside the computer only for printed, built and moves. `none`: this project does not need the stage. */
const how = z.enum(['yes', 'part', 'no', 'none']);
export const STAGES = ['designed', 'simulated', 'printed', 'built', 'moves'] as const;
export const GROUPS = ['robots', 'arms', 'flying', 'objects', 'tools'] as const;

/** Where a number comes from. The page always says it. */
const from = z.enum(['measured', 'counted', 'calculated', 'simulated', 'datasheet']);

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '*/project.yaml', generateId: ({ entry }) => entry.split('/')[0]! }),
  schema: ({ image }) => {
    const picture = z.strictObject({ file: image(), alt: words, note: words.optional() });
    const show = z.union([
      z.strictObject({ picture }),
      // A clip in this project's `footage` folder. Until it is there, the page says that it is not filmed yet.
      z.strictObject({ footage: z.string().regex(/^[a-z0-9-]+$/), wanted: words.optional() }),
      // One of the pieces in src/showcases. `set` are its settings.
      z.strictObject({ showcase: z.string(), set: z.record(z.string(), z.unknown()).optional() }),
      // This project's own 3D model, coming apart while the page scrolls.
      z.strictObject({ apart: z.literal(true) }),
    ]);
    return z.strictObject({
      name: z.string().min(1).max(24),
      /** what the letters stand for, or where the name comes from */
      long: words.optional(),
      group: z.enum(GROUPS),
      order: z.number().int(),
      /** one sentence: what it is */
      line: words,
      /** two or three sentences for the top of its page */
      about: words.optional(),
      /** one sentence: how far it is today, true on the day of `checked` */
      today: words,
      checked: z.coerce.date(),
      stages: z.strictObject(Object.fromEntries(STAGES.map((s) => [s, how])) as Record<(typeof STAGES)[number], typeof how>).optional(),
      /** name of the public repository at github.com/Project-Olivaw */
      repository: z.string().optional(),
      /** the licence of that repository, one of src/lib/licences.ts; leave it out when there is none */
      licence: z.enum(LICENCE_IDS).optional(),
      /** the line from its NOTICE that people copy to give the credit */
      credit: z.string().startsWith('Based on ').optional(),
      /** when there is a `model.parts` in the folder */
      model: z
        .strictObject({
          /** names of the parts that are printed; `leg_*` means all that start with `leg_` */
          real: z.array(z.string()).default([]),
          /** the view of the pictures and of the page: degrees round it and up */
          az: z.number().default(38),
          el: z.number().default(14),
          /** height of the whole thing in millimetres, when the model carries more than the robot */
          tall: z.number().optional(),
        })
        .optional(),
      /** the picture when there is no model; `top: false` keeps it off the top of the project's own page */
      cover: picture.extend({ top: z.boolean().default(true) }).optional(),
      story: z
        .array(
          z.strictObject({
            title: words,
            text: words,
            show: show.optional(),
            /** side: picture beside the text. wide: across the page. black: across the page on black. */
            look: z.enum(['side', 'wide', 'black']).default('side'),
          }),
        )
        .default([]),
      numbers: z.array(z.strictObject({ value: z.string(), what: words, from })).default([]),
      credits: words.optional(),
    }).refine(({ licence, credit }) => licence !== 'CERN-OHL-P-2.0' || credit, { path: ['credit'], error: 'this licence asks for the credit line of the NOTICE: write it here' });
  },
});

/** Written by `pnpm footage`: one folder for each clip, beside the project it belongs to. */
const footage = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '*/footage/*/clip.yaml', generateId: ({ entry }) => entry.replace('/footage/', '/').replace('/clip.yaml', '') }),
  schema: ({ image }) =>
    z.strictObject({
      title: words,
      /** what one sees, for people who cannot */
      alt: words,
      kind: z.enum(['real', 'simulated']),
      filmed: z.coerce.date(),
      seconds: z.number().positive(),
      width: z.number().int(),
      height: z.number().int(),
      sound: z.boolean(),
      poster: image(),
      credits: words.optional(),
      files: z.array(z.strictObject({ file: z.string(), type: z.string(), height: z.number().int() })).min(1),
    }),
});

export const collections = { projects, footage };
