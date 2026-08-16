import dataSource from '../data-source';
import { Gateway } from '../../gateways/entities/gateway.entity';
import { RetryPolicy } from '../../retry-policies/entities/retry-policy.entity';

const gateways: Partial<Gateway>[] = [
  {
    name: 'razorpay',
    displayName: 'Razorpay',
    successRate: 0.87,
    baseLatencyMs: 240,
    supportedMethods: ['UPI', 'CARD', 'NETBANKING', 'WALLET'],
    methodAffinity: { UPI: 0.9, CARD: 0.85, NETBANKING: 0.82, WALLET: 0.8 },
    bankAffinity: { HDFC: 0.9, ICICI: 0.88, AXIS: 0.84, SBI: 0.8 },
    amountTiers: { small: 0.9, medium: 0.87, large: 0.82 },
    timePenalties: { '2': -4, '3': -6, '4': -4 },
  },
  {
    name: 'payu',
    displayName: 'PayU',
    successRate: 0.84,
    baseLatencyMs: 330,
    supportedMethods: ['UPI', 'CARD', 'NETBANKING'],
    methodAffinity: { UPI: 0.84, CARD: 0.83, NETBANKING: 0.9 },
    bankAffinity: { SBI: 0.94, PNB: 0.9, BOB: 0.88, HDFC: 0.85, AXIS: 0.8 },
    amountTiers: { small: 0.88, medium: 0.87, large: 0.8 },
    timePenalties: { '13': -5, '14': -3 },
  },
  {
    name: 'cashfree',
    displayName: 'Cashfree',
    successRate: 0.83,
    baseLatencyMs: 290,
    supportedMethods: ['UPI', 'CARD'],
    methodAffinity: { UPI: 0.92, CARD: 0.78 },
    bankAffinity: { HDFC: 0.88, ICICI: 0.85, AXIS: 0.9 },
    amountTiers: { small: 0.92, medium: 0.83, large: 0.7 },
    timePenalties: {},
  },
  {
    name: 'juspay',
    displayName: 'Juspay',
    successRate: 0.89,
    baseLatencyMs: 180,
    supportedMethods: ['UPI', 'CARD', 'NETBANKING', 'WALLET'],
    methodAffinity: { UPI: 0.95, CARD: 0.86, NETBANKING: 0.88, WALLET: 0.9 },
    bankAffinity: { HDFC: 0.92, AXIS: 0.88, KOTAK: 0.93, ICICI: 0.9, SBI: 0.8 },
    amountTiers: { small: 0.95, medium: 0.9, large: 0.88 },
    timePenalties: { '0': -3, '1': -5, '2': -8, '3': -10, '4': -8, '5': -3 },
  },
  {
    name: 'hdfc_gateway',
    displayName: 'HDFC Payment Gateway',
    successRate: 0.78,
    baseLatencyMs: 650,
    supportedMethods: ['CARD', 'NETBANKING'],
    methodAffinity: { CARD: 0.75, NETBANKING: 0.95 },
    bankAffinity: { HDFC: 0.98 },
    amountTiers: { small: 0.72, medium: 0.8, large: 0.92 },
    timePenalties: { '12': -12, '13': -15, '14': -12 },
  },
];

const merchants = ['amazon', 'swiggy', 'zomato', 'flipkart'];

async function seed() {
  await dataSource.initialize();
  const gatewayRepo = dataSource.getRepository(Gateway);
  const retryRepo = dataSource.getRepository(RetryPolicy);

  for (const gateway of gateways) {
    await gatewayRepo.upsert(gateway, ['name']);
  }

  for (const merchantId of merchants) {
    await retryRepo.upsert(
      {
        merchantId,
        maxAttempts: 3,
        latencyBudgetMs: 10000,
        retryOnTimeout: false,
        enabled: true,
      },
      ['merchantId'],
    );
  }

  await dataSource.destroy();
}

seed().catch(async (error) => {
  console.error(error);
  if (dataSource.isInitialized) {
    await dataSource.destroy();
  }
  process.exit(1);
});
