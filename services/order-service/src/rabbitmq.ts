import amqplib, { Channel, ChannelModel } from 'amqplib';
import { v4 as uuidv4 } from 'uuid';
import { config } from './config';
import { logger } from './middleware/logger';

let connection: ChannelModel | null = null;
let channel: Channel | null = null;
let isConnected = false;

const MAX_RETRIES = 10;
const RETRY_DELAY_MS = 3000;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function connectRabbitMQ(): Promise<void> {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      logger.info(`Connecting to RabbitMQ (attempt ${attempt}/${MAX_RETRIES})...`);
      const conn = await amqplib.connect(config.rabbitmq.url);
      const ch = await conn.createChannel();

      await ch.assertExchange(config.rabbitmq.exchange, 'topic', {
        durable: true,
      });

      conn.on('error', (err) => {
        logger.error('RabbitMQ connection error', { error: err.message });
        isConnected = false;
      });

      conn.on('close', () => {
        logger.warn('RabbitMQ connection closed, will attempt reconnect');
        isConnected = false;
        setTimeout(() => connectRabbitMQ().catch(() => {}), RETRY_DELAY_MS);
      });

      connection = conn;
      channel = ch;
      isConnected = true;
      logger.info('Connected to RabbitMQ successfully');
      return;
    } catch (err: any) {
      logger.warn(`RabbitMQ connection attempt ${attempt} failed: ${err.message}`);
      if (attempt < MAX_RETRIES) {
        await sleep(RETRY_DELAY_MS);
      }
    }
  }
  logger.error(`Failed to connect to RabbitMQ after ${MAX_RETRIES} attempts`);
}

export interface EventEnvelope {
  eventId: string;
  eventType: string;
  version: string;
  timestamp: string;
  correlationId: string;
  data: Record<string, any>;
}

export async function publishEvent(
  eventType: string,
  data: Record<string, any>,
  correlationId: string
): Promise<void> {
  if (!channel || !isConnected) {
    logger.warn('RabbitMQ not connected, cannot publish event', { eventType });
    return;
  }

  const envelope: EventEnvelope = {
    eventId: uuidv4(),
    eventType,
    version: '1.0',
    timestamp: new Date().toISOString(),
    correlationId,
    data,
  };

  try {
    channel.publish(
      config.rabbitmq.exchange,
      eventType,
      Buffer.from(JSON.stringify(envelope)),
      {
        persistent: true,
        contentType: 'application/json',
        messageId: envelope.eventId,
        correlationId,
        timestamp: Math.floor(Date.now() / 1000),
      }
    );

    logger.info('Event published', {
      eventType,
      eventId: envelope.eventId,
      correlationId,
    });
  } catch (err: any) {
    logger.error('Failed to publish event', {
      eventType,
      error: err.message,
      correlationId,
    });
  }
}

export function isRabbitMQConnected(): boolean {
  return isConnected;
}

export async function shutdownRabbitMQ(): Promise<void> {
  try {
    if (channel) {
      await channel.close();
    }
    if (connection) {
      await connection.close();
    }
    isConnected = false;
    logger.info('RabbitMQ connection closed');
  } catch (err: any) {
    logger.error('Error closing RabbitMQ connection', { error: err.message });
  }
}
