import { getGoogleSheets } from '@/lib/googleSheetActions';
import GoogleSheetsManager from '@/components/owner/sheets/GoogleSheetsManager';

export const metadata = {
  title: 'Google Sheets | Owner Portal',
  description: 'Manage and access your Google Sheets and rate analysis spreadsheets.',
};

export default async function OwnerSheetsPage() {
  const sheets = await getGoogleSheets();

  return (
    <div className="w-full">
      <GoogleSheetsManager initialSheets={sheets} />
    </div>
  );
}
