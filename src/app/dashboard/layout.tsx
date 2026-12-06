
import GdpConnectionStatus from '@/components/GdpConnectionStatus';


import GdpActivityTracker from '@/components/GdpActivityTracker';
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <><><GdpActivityTracker />{children}<GdpConnectionStatus /></></>;
}
