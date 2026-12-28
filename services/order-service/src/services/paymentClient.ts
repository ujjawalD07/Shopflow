import axios, { AxiosInstance } from 'axios';
import { config } from '../config';

const client: AxiosInstance = axios.create({
  baseURL: config.services.paymentServiceUrl,
  timeout: config.httpTimeout,
  validateStatus: (status) => (status >= 200 && status < 300) || status === 402,
});

export interface ProcessPaymentRequest {
  orderId: string;
  userId: string;
  amount: number;
  currency: string;
  simulateFailure?: boolean;
}

export interface ProcessPaymentResponse {
  transactionId: string;
  status: 'SUCCEEDED' | 'FAILED';
  reason?: string;
}

export async function processPayment(
  data: ProcessPaymentRequest,
  correlationId: string,
  idempotencyKey: string
): Promise<ProcessPaymentResponse> {
  const response = await client.post<ProcessPaymentResponse>(
    '/internal/payments/process',
    data,
    {
      headers: {
        'X-Internal-Token': config.internalServiceToken,
        'X-Correlation-Id': correlationId,
        'Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
    }
  );

  return response.data;
}
