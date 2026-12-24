// Reminders on this phone, under what is next (public/push.js, the same switch as /app and /r/).
import Remind from '../../client/remind';
import type { CardProps } from '../types';

export const meta = { id: 'reminders', tab: 'home' as const, order: 40 };

export default function Reminders({ me }: CardProps) {
  return me.demo ? null : <Remind booked={me.upcoming.length > 0} />;
}
