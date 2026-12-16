import { asWorld, type World } from './domain';

/** The choices of the gadget's setting. "auto" is the default: the site's own records first. */
export const WORLD_CHOICES = [
  {
    name: 'world',
    value: 'auto',
    label: "This site's records (the public sample until it has some)",
  },
  { name: 'world', value: 'real', label: "This site's records only" },
  { name: 'world', value: 'sample', label: 'The public sample: Wikimedia, replayed' },
];

/** The world a gadget was set to, read from its saved configuration; none means "auto". */
export function gadgetWorld(context: unknown): World | undefined {
  const extension = (
    context as { extension?: { gadgetConfiguration?: { world?: unknown } } } | undefined
  )?.extension;
  return asWorld(extension?.gadgetConfiguration?.world);
}
