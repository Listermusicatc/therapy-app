declare module 'react-big-calendar' {
  import { ComponentType } from 'react';

  export interface CalendarProps {
    localizer: any;
    events: any[];
    startAccessor: string;
    endAccessor: string;
    style?: React.CSSProperties;
    selectable?: boolean;
    onSelectSlot?: (slotInfo: any) => void;
    onSelectEvent?: (event: any) => void;
  }

  export const Calendar: ComponentType<CalendarProps>;
  export function dateFnsLocalizer(config: any): any;
}
