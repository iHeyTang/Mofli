import { parts } from '@mofli/grove/accessories';
export const extraParts = parts.filter(
  (p) => p.attachment.id !== 'hat' && p.attachment.id !== 'bow',
);
