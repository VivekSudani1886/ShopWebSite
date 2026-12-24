import { cookies } from 'next/headers';
import CustomerPortalClient from '@/components/public/CustomerPortalClient';
import MyBillsLoadingModal from '@/components/public/MyBillsLoadingModal';
import { CUSTOMER_PORTAL_COOKIE } from '@/lib/customerPortalAuth';

export default async function MyBillsLoading() {
  const cookieStore = await cookies();
  const hasSession = cookieStore.has(CUSTOMER_PORTAL_COOKIE);

  if (!hasSession) {
    return <CustomerPortalClient sessionData={null} />;
  }

  return <MyBillsLoadingModal />;
}
