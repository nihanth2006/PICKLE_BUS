import type { WorkflowStepStatus } from '@/services/newManufacturerWorkflowService';

export const ManufacturerDesignTokens = {
  forestGreen: '#0E6626',
  deepGreen: '#064D20',
  forestDarkAccent: '#0A4B1C',
  ivoryBg: '#FFFDF7',
  warmCreamBg: '#FFF8EB',
  cardCreamSurface: '#FFFBF0',
  cardWhiteSurface: '#FFFFFF',
  gold: '#D4AF37',
  goldBright: '#F4CE5C',
  goldSoftBg: 'rgba(212, 175, 55, 0.14)',
  goldBorderSubtle: 'rgba(212, 175, 55, 0.55)',
  darkGreenText: '#064D20',
  bodyText: '#2D4735',
  mutedText: '#56705D',
} as const;

export function getWorkflowStatusStyle(status: WorkflowStepStatus): {
  bg: string;
  border: string;
  text: string;
  barColor: string;
  icon:
    | 'checkmark-circle'
    | 'time'
    | 'hourglass'
    | 'lock-closed'
    | 'ellipse-outline';
} {
  switch (status) {
    case 'Completed':
      return {
        bg: '#DCFCE7',
        border: '#16A34A',
        text: '#064D20',
        barColor: '#0E6626',
        icon: 'checkmark-circle',
      };
    case 'In Progress':
      return {
        bg: '#FEF3C7',
        border: '#D4AF37',
        text: '#78350F',
        barColor: '#D97706',
        icon: 'time',
      };
    case 'Pending Verification':
      return {
        bg: '#E0F2FE',
        border: '#0284C7',
        text: '#075985',
        barColor: '#0284C7',
        icon: 'hourglass',
      };
    case 'Blocked':
      return {
        bg: '#FEE2E2',
        border: '#DC2626',
        text: '#991B1B',
        barColor: '#DC2626',
        icon: 'lock-closed',
      };
    case 'Not Started':
    default:
      return {
        bg: '#F3F4F6',
        border: '#9CA3AF',
        text: '#374151',
        barColor: '#9CA3AF',
        icon: 'ellipse-outline',
      };
  }
}
