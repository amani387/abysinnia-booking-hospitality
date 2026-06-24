import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AbyssiniaBooking — Ethiopia\'s Premier Hospitality Gateway',
  description: 'Book hotels and restaurants on an interactive floor map across Addis Ababa',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
