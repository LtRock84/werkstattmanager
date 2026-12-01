<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Service;

use OCA\Werkstattmanager\Db\Store;

final class VehicleContacts {
	public static function owner(Store $store, array $vehicle): ?array {
		return empty($vehicle['customer_id']) ? null : $store->get('customers', $vehicle['customer_id']);
	}

	public static function driverAllowed(array $vehicle, ?array $owner): bool {
		if ($vehicle['archived'] || ($owner['archived'] ?? false)) {
			return false;
		}
		if (in_array($owner['contact_type'] ?? '', ['company', 'own_company'], true)) {
			return true;
		}
		return ($vehicle['driver_opt_in'] ?? false)
			|| (empty($owner['contact_type']) && $vehicle['kind'] === 'fleet' && ($vehicle['driver_opt_in'] ?? null) === null);
	}

	public static function canNotify(array $vehicle, ?array $owner): bool {
		return $owner !== null && ($vehicle['customer_id'] ?? null) === $owner['id'] && !$owner['archived']
			&& ($vehicle['kind'] === 'customer' || !empty($owner['contact_type']));
	}

	public static function billingKind(array $vehicle, ?array $owner): string {
		if (!$owner || empty($owner['contact_type'])) {
			return $vehicle['kind'];
		}
		return $owner['contact_type'] === 'own_company' ? 'fleet' : 'customer';
	}

	public static function revoke(Store $store, string $vehicleId): void {
		do {
			$links = $store->find('links', ['vehicle_id' => $vehicleId, 'revoked' => false], 500);
			foreach ($links as $link) {
				$store->update('links', $link, ['revoked' => true, 'token_cipher' => null]);
			}
		} while (count($links) === 500);
	}
}
