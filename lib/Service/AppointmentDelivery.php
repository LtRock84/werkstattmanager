<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Service;

use OCA\Werkstattmanager\Db\Store;
use OCA\Werkstattmanager\Domain\AppointmentCalendar;
use OCA\Werkstattmanager\Domain\Problem;
use Psr\Log\LoggerInterface;

final class AppointmentDelivery {
	public function __construct(
		private Store $store,
		private CalendarDelivery $calendar,
		private WorkshopMailer $mailer,
		private CustomerMailTemplates $templates,
		private CustomerReminders $reminders,
		private PickupPasses $pickup,
		private PickupQrCode $pickupQr,
		private LoggerInterface $logger,
	) {
	}
	public function run(): void {
		// A crash while SMTP is in flight is ambiguous: require manual retry rather than quietly sending twice.
		foreach ($this->store->find('deliveries', ['status' => 'sending'], 100) as $row) {
			if ($row['updated_at'] < time() - 600) {
				$this->store->update('deliveries', $row, [
					'status' => 'uncertain',
					'last_error' => 'Versandausgang unklar. Vor Wiederholung prüfen.',
				]);
			}
		}
		$deadline = microtime(true) + 45;
		foreach ($this->store->pendingWork('deliveries', time()) as $row) {
			if (microtime(true) >= $deadline) {
				break;
			}
			$smtpAttempted = false;
			$status = 'sent';
			try {
				if ($row['channel'] === 'calendar' && !$this->calendar->enabled()) {
					$this->store->update('deliveries', $row, ['status' => 'cancelled', 'last_error' => '']);
					continue;
				}
				$payload = $row['payload'];
				$isPickup = in_array($row['kind'], ['pickup_code', 'pickup_ready'], true);
				if ($isPickup) {
					try {
						$payload = $this->pickup->deliveryData($row['pickup_link_id'], $payload['customer_email'], $row['kind'] === 'pickup_ready');
						$obsolete = false;
					} catch (Problem $e) {
						if (in_array($e->error, ['obsolete', 'pickup_link'], true)) {
							$this->store->update('deliveries', $row, ['status' => 'cancelled', 'last_error' => '']);
							continue;
						}
						throw $e;
					}
				} elseif ($row['kind'] === 'deadline') {
					$obsolete = !$this->reminders->valid($payload);
				} else {
					$a = $this->store->get('appointments', $row['appointment_id']);
					$calendarFields = [
						'title',
						'arrival',
						'pickup',
						'work_start',
						'allocations',
						'status',
					];
					$obsolete
						= $row['channel'] === 'calendar'
						&& array_intersect_key($a, array_flip($calendarFields))
							!== array_intersect_key($payload, array_flip($calendarFields));
					if ($row['kind'] === 'ready') {
						$vehicle = $this->store->get('vehicles', $a['vehicle_id']);
						$obsolete = $a['status'] !== 'confirmed' || $a['stage'] !== 'ready' || !$a['notify_ready'] || $a['customer_email'] !== $payload['customer_email'] || $a['vehicle_id'] !== $payload['vehicle_id'] || $a['arrival'] !== $payload['arrival'] || $a['pickup'] !== $payload['pickup'] || $vehicle['archived'] || !VehicleContacts::canNotify($vehicle, VehicleContacts::owner($this->store, $vehicle));
					} elseif ($row['kind'] === 'reminder') {
						$obsolete
							= $a['status'] !== 'confirmed'
							|| !$a['reminder']
							|| $a['vehicle_id'] !== $payload['vehicle_id']
							|| $a['arrival'] !== $payload['arrival']
							|| $a['customer_email'] !== $payload['customer_email']
							|| strtotime($a['arrival']) <= time();
					} elseif ($row['kind'] === 'pickup_cancel') {
						$obsolete = $a['pickup'] !== null || $a['customer_email'] !== $payload['customer_email'];
					} elseif ($row['channel'] === 'email' && $row['kind'] !== 'cancel') {
						$obsolete
							= $a['status'] !== 'confirmed'
							|| $a['vehicle_id'] !== $payload['vehicle_id']
							|| $a['customer_email'] !== $payload['customer_email']
							|| $a['arrival'] !== $payload['arrival']
							|| $a['pickup'] !== $payload['pickup'];
					}
				}

				if ($obsolete) {
					$this->store->update('deliveries', $row, ['status' => 'cancelled']);
					continue;
				}
				$appointmentPickup = $row['channel'] === 'email' && $a['notify_ready'] && in_array($row['kind'], ['confirm', 'update', 'reminder', 'ready'], true);
				if ($appointmentPickup) {
					try {
						$payload = array_replace($payload, $this->pickup->appointmentDeliveryData($a));
					} catch (Problem $e) {
						if ($e->error === 'pickup_link') {
							$this->store->update('deliveries', $row, ['status' => 'cancelled', 'last_error' => 'Abholcode ist nicht mehr gültig.']);
							continue;
						}
						throw $e;
					}
				}
				$row = $this->store->update('deliveries', $row, ['status' => 'sending']);
				if ($row['channel'] === 'calendar') {
					$this->calendar->send($payload, $row['kind']);
				} else {
					$text = $this->templates->render($row['kind'], $payload);
					if (($isPickup || $appointmentPickup) && !str_contains($text['body'], $payload['pickup_url'])) {
						$text['body'] .= "\n\nIhr übertragbarer Abholcode ist als QR-Bild angehängt. Bitte vertraulich behandeln und bei der Abholung vorzeigen. Die Abholung ist erst nach Bestätigung durch die Werkstatt möglich.\nAbholseite: " . $payload['pickup_url'];
					}
					$ics = in_array($row['kind'], ['ready', 'deadline', 'pickup_code', 'pickup_ready'], true) ? '' : AppointmentCalendar::build($payload, $row['kind'] === 'pickup_cancel' ? 'cancel' : $row['kind'], only: $row['kind'] === 'pickup_cancel' ? 'pickup' : null);
					$files = ($isPickup || $appointmentPickup) ? [['content' => $this->pickupQr->png($payload['pickup_url']), 'name' => 'abholcode.png', 'mime' => 'image/png']] : [];
					$send = $this->mailer->prepare($payload['customer_email'], $text['subject'], $text['body'], $ics, $files);
					$smtpAttempted = true;
					$status = $send();
					if ($isPickup) {
						$this->pickup->sent($row['pickup_link_id'], $row['kind'] === 'pickup_ready');
					}
				}
				$this->store->update('deliveries', $row, ['status' => $status, 'last_error' => '']);
			} catch (\Throwable $e) {
				// A stale optimistic claim means another worker already owns this record.
				if ($e instanceof Problem && $e->error === 'conflict') {
					continue;
				}
				$attempt = $row['attempts'] + 1;
				$this->store->update('deliveries', $row, [
					'status' => $smtpAttempted
						? 'uncertain'
						: ($attempt >= 10
							? 'failed'
							: 'pending'),
					'attempts' => $attempt,
					'next_try' => time() + min(86400, 60 * 2 ** min($attempt, 10)),
					'last_error'
						=> $e instanceof Problem
							? $e->getMessage()
							: 'Zustellung fehlgeschlagen. Kalender- oder SMTP-Konfiguration prüfen.',
				]);
				$this->logger->warning('Werkstatt appointment delivery failed', [
					'app' => 'werkstattmanager',
					'exception_class' => get_class($e),
					'channel' => $row['channel'],
				]);
			}
		}
	}
}
