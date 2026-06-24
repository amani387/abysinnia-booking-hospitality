import { MerchantGate } from '@/components/merchant/MerchantGate';

export default function MerchantRootLayout({ children }: { children: React.ReactNode }) {
  return <MerchantGate>{children}</MerchantGate>;
}
