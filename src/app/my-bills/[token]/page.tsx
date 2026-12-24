import { getCustomerByShareToken } from '@/lib/customerPortalAuth';
import { buildCustomerPortalSessionData } from '@/lib/customerPortalData';
import CustomerPortalClient from '@/components/public/CustomerPortalClient';
import ExpiredLinkView from '@/components/public/ExpiredLinkView';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Customer Bill & History | Kuber Sales Agency',
  description: 'View your wholesale bills, purchase items, payment history, and download bill images.',
};

export default async function CustomerDirectSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await getCustomerByShareToken(token);

  if (!result) {
    return <ExpiredLinkView />;
  }

  if (!result.portalEnabled) {
    return (
      <CustomerPortalClient
        sessionData={null}
        sessionNotice="DISABLED"
        isShareLinkMode={true}
        noticeCustomer={{
          name: result.customer.name,
          nameGu: result.customer.nameGu,
          phone: result.customer.phone,
        }}
      />
    );
  }

  const sessionData = await buildCustomerPortalSessionData(result.customer);
  return <CustomerPortalClient sessionData={sessionData} isShareLinkMode={true} />;
}
