import prisma from '../src/lib/prisma';

async function main() {
  const customer = await prisma.customer.findUnique({
    where: { id: 'f06f00fc-16f6-44b6-ac18-030ae9773aaa' },
    include: {
      bills: {
        include: { payments: true },
        orderBy: { billDate: 'desc' },
      },
      payments: true,
    },
  });

  console.log('Customer:', customer?.name);
  console.log('Bills count:', customer?.bills.length);
  for (const b of customer!.bills) {
    console.log(`- ${b.billNumber}: Total=${b.totalAmount}, SettledAmount=${(b as any).settledAmount}, SettledAt=${(b as any).settledAt}, Status=${b.status}`);
  }
  console.log('Payments count:', customer?.payments.length);
  for (const p of customer!.payments) {
    console.log(`- Pay ${p.id}: Amount=${p.amount}, Date=${p.paymentDate}, Notes=${p.notes}`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
