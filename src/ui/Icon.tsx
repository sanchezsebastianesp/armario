import type { LucideIcon } from 'lucide-react';

type Props = { icon: LucideIcon; size?: 20 | 24 };

/** Único punto de entrada a Lucide: mismo trazo y solo 20 o 24 px (PLAN §3.6). */
export function Icon({ icon: Glyph, size = 24 }: Props) {
  return <Glyph size={size} strokeWidth={1.75} aria-hidden="true" focusable="false" />;
}
