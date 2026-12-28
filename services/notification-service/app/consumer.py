from __future__ import annotations

import json
import logging
import threading
import time
import uuid

import pika

from app.config import RABBITMQ_EXCHANGE, RABBITMQ_QUEUE, RABBITMQ_URL
from app.database import get_connection

logger = logging.getLogger(__name__)

_rabbitmq_connected = False
_stop_event = threading.Event()


def is_rabbitmq_connected() -> bool:
    return _rabbitmq_connected


def _build_message(event_type: str, data: dict) -> str:
    order_id = data.get("orderId", "unknown")
    if event_type == "order.confirmed":
        amount = data.get("totalAmount", 0)
        return f"Your order {order_id} has been confirmed! Total: ${amount}"
    if event_type == "order.payment_failed":
        reason = data.get("reason", "Payment declined")
        return f"Payment failed for order {order_id}. Reason: {reason}"
    if event_type == "order.cancelled":
        return f"Your order {order_id} has been cancelled."
    if event_type == "order.shipped":
        return f"Your order {order_id} has been shipped!"
    return f"Order update ({event_type}) for order {order_id}."


def _process_message(body: bytes) -> None:
    payload = json.loads(body.decode("utf-8"))
    event_id = str(payload.get("eventId") or uuid.uuid4())
    event_type = str(payload.get("eventType") or "order.unknown")
    correlation_id = str(payload.get("correlationId") or "")
    data = payload.get("data") or {}
    order_id = str(data.get("orderId") or "")
    user_id = str(data.get("userId") or "")

    if not order_id or not user_id:
        logger.warning("Skipping event without orderId/userId", extra={"correlationId": correlation_id})
        return

    message_text = _build_message(event_type, data)

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM notifications WHERE event_id = %s", (event_id,))
            if cur.fetchone():
                logger.info("Duplicate event skipped: %s", event_id, extra={"correlationId": correlation_id})
                return

            cur.execute(
                """
                INSERT INTO notifications (event_id, order_id, user_id, event_type, channel, status, message)
                VALUES (%s, %s, %s, %s, 'email', 'SENT', %s)
                """,
                (event_id, order_id, user_id, event_type, message_text),
            )
        conn.commit()

    logger.info(
        "Notification sent for order=%s type=%s",
        order_id,
        event_type,
        extra={"correlationId": correlation_id},
    )


def _consume_loop() -> None:
    global _rabbitmq_connected
    backoff = 2
    attempt = 0

    while not _stop_event.is_set():
        connection = None
        try:
            attempt += 1
            logger.info("Connecting to RabbitMQ (attempt %d)...", attempt)
            params = pika.URLParameters(RABBITMQ_URL)
            params.heartbeat = 30
            connection = pika.BlockingConnection(params)
            channel = connection.channel()

            channel.exchange_declare(exchange=RABBITMQ_EXCHANGE, exchange_type="topic", durable=True)
            channel.queue_declare(queue=RABBITMQ_QUEUE, durable=True)
            channel.queue_bind(exchange=RABBITMQ_EXCHANGE, queue=RABBITMQ_QUEUE, routing_key="order.*")
            channel.queue_bind(exchange=RABBITMQ_EXCHANGE, queue=RABBITMQ_QUEUE, routing_key="payment.*")
            channel.basic_qos(prefetch_count=10)

            _rabbitmq_connected = True
            backoff = 2
            attempt = 0
            logger.info("RabbitMQ consumer connected and listening on %s", RABBITMQ_QUEUE)

            def on_message(ch, method, _properties, body):
                try:
                    _process_message(body)
                    ch.basic_ack(delivery_tag=method.delivery_tag)
                except Exception as exc:
                    logger.exception("Error processing notification event: %s", exc)
                    ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)

            channel.basic_consume(queue=RABBITMQ_QUEUE, on_message_callback=on_message)

            while not _stop_event.is_set() and connection.is_open:
                connection.process_data_events(time_limit=1)

        except Exception as exc:
            _rabbitmq_connected = False
            logger.warning("RabbitMQ connection error: %s. Retrying in %ds...", exc, backoff)
            time.sleep(backoff)
            backoff = min(backoff * 2, 30)
        finally:
            _rabbitmq_connected = False
            if connection and connection.is_open:
                try:
                    connection.close()
                except Exception:
                    pass


def start_consumer_thread() -> threading.Thread:
    _stop_event.clear()
    thread = threading.Thread(target=_consume_loop, name="rabbitmq-consumer", daemon=True)
    thread.start()
    return thread


def stop_consumer() -> None:
    _stop_event.set()
