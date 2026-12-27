import {
  Brain,
  Code2,
  Cpu,
  Flame,
  FlaskConical,
  Globe,
  Layers,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { ShortcutIconId } from '../../types/vision';

export const SHORTCUT_ICON_OPTIONS: Array<{ id: ShortcutIconId; label: string }> = [
  { id: 'sparkles', label: 'Sparkles' },
  { id: 'brain', label: 'Brain' },
  { id: 'code', label: 'Code' },
  { id: 'zap', label: 'Fast' },
  { id: 'globe', label: 'Globe' },
  { id: 'cpu', label: 'Chip' },
  { id: 'flask', label: 'Lab' },
  { id: 'shield', label: 'Shield' },
  { id: 'flame', label: 'Flame' },
  { id: 'layers', label: 'Layers' },
];

export function ShortcutIcon({ id, className = 'h-3.5 w-3.5' }: { id: ShortcutIconId; className?: string }) {
  switch (id) {
    case 'brain':
      return <Brain className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
}
