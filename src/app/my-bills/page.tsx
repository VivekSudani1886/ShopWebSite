import { getPortalSessionWithReason } from '@/lib/customerPortalAuth';
import { buildCustomerPortalSessionData } from '@/lib/customerPortalData';
import CustomerPortalClient from '@/components/public/CustomerPortalClient';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Customer Bill & History',
  description: 'View your wholesale bills, purchase items, payment history, and download PDF bills.',
};

export default async function MyBillsPortalPage() {
  const { customer, invalidReason } = await getPortalSessionWithReason();

  if (!customer || invalidReason !== null) {
    return (
      <CustomerPortalClient
        sessionData={null}
        sessionNotice={invalidReason}
        noticeCustomer={
          customer
            ? {
                name: customer.name,
                nameGu: customer.nameGu,
                phone: customer.phone,
              }
            : null
        }
      />
    );
  }

  const sessionData = await buildCustomerPortalSessionData(customer);
  return <CustomerPortalClient sessionData={sessionData} />;
}
