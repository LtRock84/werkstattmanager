<?php

declare(strict_types=1);

namespace OCA\Werkstattmanager\Service;

use OCA\Werkstattmanager\Db\Store;
use OCA\Werkstattmanager\Domain\Problem;
use OCA\Werkstattmanager\Domain\StakisCsv;

final class StakisImport {
	public function __construct(
		private Store $store,
		private Catalog $catalog,
		private Access $access,
	) {
	}

	public function run(string $csv, ?string $confirmation = null): array {
		$this->access->master();
		$rows = StakisCsv::parse($csv);
		if ($confirmation === null) {
			$plan = $this->plan($rows);
			return $plan['summary'] + ['confirmation' => $this->confirmation($csv, $plan)];
		}
		return $this->store->transaction(function () use ($csv, $rows, $confirmation) {
			$this->store->lock('planning', PlanningLedger::ID);
			$plan = $this->plan($rows);
			if (!hash_equals($this->confirmation($csv, $plan), $confirmation)) {
				throw new Problem('conflict', 'Datei oder Bestand geändert. Bitte die Vorschau neu erstellen.', 409);
			}
			$owners = $plan['owners'];
			foreach ($plan['customers'] as $number => $customer) {
				$owners[$number] = $this->catalog->saveInTransaction('customers', $customer)['id'];
			}
			foreach ($plan['vehicles'] as [$number, $vehicle]) {
				$this->catalog->saveInTransaction('vehicles', $vehicle + ['customer_id' => $owners[$number]]);
			}
			return $plan['summary'];
		});
	}

	private function confirmation(string $csv, array $plan): string {
		return hash('sha256', serialize([hash('sha256', $csv), $plan]));
	}

	private function plan(array $rows): array {
		$summary = [
			'rows' => count($rows), 'customers_new' => 0, 'customers_existing' => 0, 'customers_blocked' => 0,
			'vehicles_new' => 0, 'vehicles_existing' => 0, 'vehicles_blocked' => 0, 'issues' => [],
		];
		$groups = $plateLines = $vinLines = [];
		foreach ($rows as $line => $row) {
			$number = strtoupper($row['Kundennummer']);
			if ($number !== '') {
				$groups[$number][$line] = $row;
			}
			$this->index($plateLines, StakisCsv::vehicleKey($row['Kennzeichen']), $line);
			$this->index($vinLines, StakisCsv::vehicleKey($row['Fahrgestellnummer']), $line);
		}
		$byNumber = $byName = $byEmail = [];
		foreach ($this->records('customers') as $customer) {
			$number = $customer['stakis_customer_number'] ?? null;
			if ($number !== null) {
				$byNumber[$number] = $customer;
			}
			$this->index($byName, StakisCsv::nameKey($customer['name'] ?? ''), $customer['id']);
			$this->index($byEmail, StakisCsv::nameKey($customer['email'] ?? ''), $customer['id']);
		}
		$owners = $newCustomers = [];
		foreach ($groups as $number => $group) {
			$lines = array_keys($group);
			try {
				if (!preg_match('/\A[A-Z0-9][A-Z0-9_\/-]{0,63}\z/', (string)$number)) {
					throw new Problem('customer_number_invalid', 'Ungültige Kundennummer.');
				}
				$data = StakisCsv::customer($group);
				if ($data['email'] !== '' && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
					$this->issue($summary, 'customer_email_invalid', $lines);
					$data['email'] = '';
				}
				$name = StakisCsv::nameKey($data['name']);
				$existing = $byNumber[$number] ?? null;
				if ($existing) {
					if ($existing['archived'] || $name !== StakisCsv::nameKey($existing['name'] ?? '')) {
						throw new Problem('customer_number_conflict', 'Kundennummer ist einem abweichenden Kunden zugeordnet.');
					}
					$owners[$number] = $existing['id'];
				} elseif (isset($byName[$name]) || isset($byEmail[StakisCsv::nameKey($data['email'])])) {
					throw new Problem('customer_possible_match', 'Möglicher Treffer im Kundenbestand.');
				} else {
					$newCustomers[$number] = $data + ['stakis_customer_number' => (string)$number];
				}
			} catch (Problem $e) {
				$summary['customers_blocked']++;
				$this->issue($summary, $e->error === 'validation' ? 'customer_invalid' : $e->error, $lines);
			}
		}

		$vehiclePlates = $vehicleVins = $existingVehicles = [];
		foreach ($this->records('vehicles') as $vehicle) {
			$existingVehicles[$vehicle['id']] = $vehicle;
			$this->index($vehiclePlates, StakisCsv::vehicleKey($vehicle['plate'] ?? ''), $vehicle['id']);
			$this->index($vehicleVins, StakisCsv::vehicleKey($vehicle['vin'] ?? ''), $vehicle['id']);
		}
		$newVehicles = $knownVehicles = [];
		foreach ($rows as $line => $row) {
			$number = strtoupper($row['Kundennummer']);
			if (!StakisCsv::hasVehicle($row)) {
				if ($number === '') {
					$this->issue($summary, 'customer_number_missing', [$line]);
				}
				continue;
			}
			try {
				if (!isset($owners[$number]) && !isset($newCustomers[$number])) {
					throw new Problem('vehicle_customer_missing', 'Keine eindeutige Kundenakte.');
				}
				$plate = StakisCsv::vehicleKey($row['Kennzeichen']);
				$vin = StakisCsv::vehicleKey($row['Fahrgestellnummer']);
				if ($plate === '') {
					throw new Problem('vehicle_plate_missing', 'Kennzeichen fehlt.');
				}
				if (count($plateLines[$plate] ?? []) > 1 || count($vinLines[$vin] ?? []) > 1) {
					throw new Problem('vehicle_duplicate_source', 'Kennzeichen oder FIN mehrfach im Export.');
				}
				$matchingIds = array_values(array_unique(array_merge($vehiclePlates[$plate] ?? [], $vehicleVins[$vin] ?? [])));
				if ($matchingIds === []) {
					$newVehicles[$line] = [$number, StakisCsv::vehicle($row)];
					continue;
				}
				$existing = $existingVehicles[$matchingIds[0]];
				$existingVin = StakisCsv::vehicleKey($existing['vin'] ?? '');
				if (count($matchingIds) !== 1 || $existing['archived'] || $existing['kind'] !== 'customer'
					|| $existing['customer_id'] !== ($owners[$number] ?? null)
					|| $plate !== StakisCsv::vehicleKey($existing['plate'])
					|| ($vin !== '' && $existingVin !== '' && $vin !== $existingVin)) {
					throw new Problem('vehicle_existing_conflict', 'Abweichender Treffer im Fahrzeugbestand.');
				}
				$knownVehicles[$line] = $existing['id'];
			} catch (Problem $e) {
				$summary['vehicles_blocked']++;
				$this->issue($summary, $e->error === 'validation' ? 'vehicle_invalid' : $e->error, [$line]);
			}
		}
		$summary['customers_new'] = count($newCustomers);
		$summary['customers_existing'] = count($owners);
		$summary['vehicles_new'] = count($newVehicles);
		$summary['vehicles_existing'] = count($knownVehicles);
		return ['summary' => $summary, 'customers' => $newCustomers, 'vehicles' => $newVehicles, 'owners' => $owners, 'existing' => $knownVehicles];
	}

	private function records(string $table): iterable {
		for ($offset = 0; ; $offset += 500) {
			$batch = $this->store->find($table, [], 500, $offset);
			yield from $batch;
			if (count($batch) < 500) {
				return;
			}
		}
	}

	private function issue(array &$summary, string $code, array $lines): void {
		$summary['issues'][] = ['code' => $code, 'lines' => $lines];
	}

	private function index(array &$index, string $key, int|string $value): void {
		if ($key !== '') {
			$index[$key][] = $value;
		}
	}
}
