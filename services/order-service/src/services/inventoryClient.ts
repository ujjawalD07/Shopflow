import axios, { AxiosInstance } from 'axios';
import { config } from '../config';

const client: AxiosInstance = axios.create({
  baseURL: config.services.inventoryServiceUrl,
  timeout: config.httpTimeout,
});

export interface ReserveItem {
  productId: string;
  quantity: number;
}

export interface ReserveRequest {
  orderId: string;
  items: ReserveItem[];
}

export async function reserveInventory(
  data: ReserveRequest,
  correlationId: string,
  idempotencyKey: string
): Promise<void> {
  await client.post('/internal/inventory/reserve', data, {
    headers: {
      'X-Internal-Token': config.internalServiceToken,
      'X-Correlation-Id': correlationId,
      'Idempotency-Key': idempotencyKey,
      'Content-Type': 'application/json',
    },
  });
}

export async function commitInventory(
  orderId: string,
  correlationId: string,
  idempotencyKey: string
): Promise<void> {
  await client.post(
    '/internal/inventory/commit',
    { orderId },
    {
      headers: {
        'X-Internal-Token': config.internalServiceToken,
        'X-Correlation-Id': correlationId,
        'Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
    }
  );
}

export async function releaseInventory(
  orderId: string,
  correlationId: string,
  idempotencyKey: string
): Promise<void> {
  await client.post(
    '/internal/inventory/release',
    { orderId },
    {
      headers: {
        'X-Internal-Token': config.internalServiceToken,
        'X-Correlation-Id': correlationId,
        'Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
    }
  );
}
