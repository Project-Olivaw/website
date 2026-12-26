/** The picture that chats and social networks show for a project: its drawing on white, or its cover. Made from what is in its folder. */
import { existsSync } from 'node:fs';
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { allProjects, hasPage, modelOf } from '../../lib/projects';

const [WIDTH, HEIGHT] = [1200, 630];

export const getStaticPaths = (async () => (await allProjects()).filter((p) => hasPage(p) && (modelOf(p) || p.data.cover)).map((project) => ({ params: { slug: project.id }, props: { cover: coverOf(project.data.cover?.file) } }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ cover?: string }> = async ({ params, props }) => {
  const paper = sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: '#ffffff' } });
  const still = `src/content/projects/${params.slug}/stills/now-light.webp`;
  const cover = props.cover;
  let picture = paper;
  if (existsSync(still)) picture = paper.composite([{ input: await sharp(still).trim().resize(WIDTH - 160, HEIGHT - 70, { fit: 'inside' }).toBuffer() }]);
  else if (cover) picture = sharp(cover).resize(WIDTH, HEIGHT, { fit: 'cover' });
  return new Response(new Uint8Array(await picture.jpeg({ quality: 84, mozjpeg: true }).toBuffer()), { headers: { 'content-type': 'image/jpeg' } });
};

/** Astro keeps the place of the original beside the picture's data, but does not say so in its types. */
function coverOf(file?: ImageMetadata): string | undefined {
  return (file as (ImageMetadata & { fsPath?: string }) | undefined)?.fsPath;
}
